import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from '../../utils/localDataStore';
import {
  CheckSquare,
  Download,
  Eye,
  History,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  AdminPermission,
  AdminRole,
  AdminUser,
  ALL_ADMIN_PERMISSIONS,
  AuditLog,
} from '../../types';
import { DEFAULT_ADMIN_ROLES, downloadCsv, recordAuditLog, toDateObj } from '../../utils/adminDefaults';
import { ConfirmDialog } from './ConfirmDialog';

interface RolesAndAuditPanelProps {
  adminUid: string;
  adminEmail: string;
  adminRoleName: string;
  canManageRoles: boolean;
  canViewAuditLogs: boolean;
  roles: AdminRole[];
  adminUsers: AdminUser[];
  auditLogs: AuditLog[];
  simulatedRoleId: string;
  onChangeSimulatedRoleId: (roleId: string) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

export const RolesAndAuditPanel: React.FC<RolesAndAuditPanelProps> = ({
  adminUid,
  adminEmail,
  adminRoleName,
  canManageRoles,
  canViewAuditLogs,
  roles,
  adminUsers,
  auditLogs,
  simulatedRoleId,
  onChangeSimulatedRoleId,
  onNotify,
}) => {
  const [subView, setSubView] = useState<'roles' | 'admins' | 'audit'>(
    canManageRoles ? 'roles' : 'audit'
  );

  // Role Editor State
  const [editingRole, setEditingRole] = useState<{
    id: string;
    name: string;
    description: string;
    permissions: AdminPermission[];
    isSystem: boolean;
  } | null>(null);
  const [isNewRole, setIsNewRole] = useState(false);

  // Admin User Assignment Form
  const [assignUid, setAssignUid] = useState('');
  const [assignEmail, setAssignEmail] = useState('');
  const [assignName, setAssignName] = useState('');
  const [assignRoleId, setAssignRoleId] = useState('moderator');
  const [assignStepUp, setAssignStepUp] = useState(true);

  // Audit log filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditTypeFilter, setAuditTypeFilter] = useState('all');

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    requirePhrase?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const effectiveRoles = useMemo(() => {
    if (roles.length > 0) return roles;
    return DEFAULT_ADMIN_ROLES.map((r) => ({ ...r })) as AdminRole[];
  }, [roles]);

  const handleSeedDefaultRoles = async () => {
    if (!canManageRoles) return;
    try {
      for (const r of DEFAULT_ADMIN_ROLES) {
        await setDoc(doc(db, 'adminRoles', r.id), {
          ...r,
          updatedBy: adminEmail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: 'SEED_ADMIN_ROLES',
        targetType: 'adminRole',
        targetId: 'system_roles',
        summary: 'Initialized built-in RBAC roles (Super Admin, Admin, Finance, Moderator, Support, SEO).',
      });
      onNotify('success', 'Built-in RBAC roles initialized in Firestore.');
    } catch (err) {
      onNotify('error', 'Failed to initialize built-in roles.');
      handleFirestoreError(err, OperationType.WRITE, 'adminRoles');
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRole || !canManageRoles) return;
    const cleanId = editingRole.id
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');
    if (cleanId.length < 2 || editingRole.name.trim().length < 2) {
      onNotify('error', 'Role ID and Name must be at least 2 characters.');
      return;
    }

    const prevRole = roles.find((r) => r.id === cleanId);
    try {
      await setDoc(doc(db, 'adminRoles', cleanId), {
        id: cleanId,
        name: editingRole.name.trim().slice(0, 80),
        description: editingRole.description.trim().slice(0, 400),
        permissions: editingRole.permissions,
        isSystem: editingRole.isSystem,
        updatedBy: adminEmail,
        createdAt: prevRole?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: isNewRole ? 'CREATE_ADMIN_ROLE' : 'UPDATE_ADMIN_ROLE',
        targetType: 'adminRole',
        targetId: cleanId,
        summary: `${isNewRole ? 'Created' : 'Updated'} role ${editingRole.name} (${editingRole.permissions.length} permissions)`,
        oldValue: prevRole ? { permissions: prevRole.permissions } : '',
        newValue: { permissions: editingRole.permissions },
      });

      onNotify('success', `Saved role "${editingRole.name}".`);
      setEditingRole(null);
    } catch (err) {
      onNotify('error', 'Failed to save RBAC role.');
      handleFirestoreError(err, OperationType.WRITE, `adminRoles/${cleanId}`);
    }
  };

  const handleAssignAdminUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageRoles) return;
    const cleanUid = assignUid.trim();
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(cleanUid)) {
      onNotify('error', 'Enter a valid Firebase User UID (alphanumeric/dash/underscore).');
      return;
    }
    const roleObj = effectiveRoles.find((r) => r.id === assignRoleId);
    if (!roleObj) {
      onNotify('error', 'Select a valid role.');
      return;
    }

    setConfirmState({
      open: true,
      title: `Grant ${roleObj.name} Access?`,
      description: `${assignEmail.trim()} (UID: ${cleanUid}) will receive ${roleObj.permissions.length} administrative permissions.`,
      confirmLabel: 'Assign Role',
      requirePhrase: 'GRANT ADMIN',
      onConfirm: async () => {
        try {
          await setDoc(doc(db, 'adminUsers', cleanUid), {
            uid: cleanUid,
            email: assignEmail.trim().toLowerCase(),
            displayName: assignName.trim() || assignEmail.trim().split('@')[0],
            roleId: roleObj.id,
            roleName: roleObj.name,
            permissions: roleObj.permissions,
            isActive: true,
            requireStepUpAuth: assignStepUp,
            assignedBy: adminEmail,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await recordAuditLog({
            actorUid: adminUid,
            actorEmail: adminEmail,
            actorRole: adminRoleName,
            action: 'ASSIGN_ADMIN_USER',
            targetType: 'adminUser',
            targetId: cleanUid,
            summary: `Assigned ${roleObj.name} to ${assignEmail.trim()}`,
            newValue: { roleId: roleObj.id, permissions: roleObj.permissions },
          });

          onNotify('success', `Assigned ${roleObj.name} to ${assignEmail.trim()}.`);
          setAssignUid('');
          setAssignEmail('');
          setAssignName('');
          setConfirmState(null);
        } catch (err) {
          onNotify('error', 'Could not assign admin user.');
          handleFirestoreError(err, OperationType.WRITE, `adminUsers/${cleanUid}`);
        }
      },
    });
  };

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (auditTypeFilter !== 'all' && l.targetType !== auditTypeFilter) return false;
      if (!q) return true;
      return (
        l.actorEmail.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.targetId.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, auditTypeFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 dark:bg-white/5 rounded-xl">
          {canManageRoles && (
            <>
              <button
                type="button"
                onClick={() => setSubView('roles')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  subView === 'roles'
                    ? 'bg-white dark:bg-[#2A1C19] text-[#2A1C19] dark:text-white shadow-sm'
                    : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                Roles & Permissions ({effectiveRoles.length})
              </button>
              <button
                type="button"
                onClick={() => setSubView('admins')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  subView === 'admins'
                    ? 'bg-white dark:bg-[#2A1C19] text-[#2A1C19] dark:text-white shadow-sm'
                    : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                Admin Staff ({adminUsers.length})
              </button>
            </>
          )}
          {canViewAuditLogs && (
            <button
              type="button"
              onClick={() => setSubView('audit')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                subView === 'audit'
                  ? 'bg-white dark:bg-[#2A1C19] text-[#2A1C19] dark:text-white shadow-sm'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              Audit Logs ({auditLogs.length})
            </button>
          )}
        </div>

        {/* Live Role Preview Simulator */}
        <div className="flex items-center gap-2 bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-xl px-3 py-1.5">
          <Eye className="w-3.5 h-3.5 text-[#B43E46]" />
          <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-300">
            Preview Role View:
          </span>
          <select
            value={simulatedRoleId}
            onChange={(e) => onChangeSimulatedRoleId(e.target.value)}
            className="text-xs font-bold text-[#B43E46] dark:text-[#F4A259] bg-transparent focus:outline-none cursor-pointer"
          >
            <option value="actual">My Actual Role ({adminRoleName})</option>
            {effectiveRoles.map((r) => (
              <option key={r.id} value={r.id}>
                Simulate: {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* SUBVIEW 1: Roles & Permissions */}
      {subView === 'roles' && canManageRoles && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-stone-600 dark:text-stone-300">
              Customize built-in roles or create custom roles with exact module permissions.
            </p>
            <div className="flex items-center gap-2">
              {roles.length === 0 && (
                <button
                  type="button"
                  onClick={handleSeedDefaultRoles}
                  className="px-3.5 py-2 rounded-xl border border-[#B43E46]/40 text-xs font-semibold text-[#B43E46] dark:text-[#F4A259] hover:bg-[#B43E46]/5 cursor-pointer"
                >
                  Save Built-In Roles to Firestore
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsNewRole(true);
                  setEditingRole({
                    id: `custom_role_${Date.now().toString(36)}`,
                    name: '',
                    description: '',
                    permissions: ['view_analytics'],
                    isSystem: false,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Custom Role
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {effectiveRoles.map((role) => (
              <div
                key={role.id}
                className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#B43E46]" />
                      <h3 className="font-bold text-sm text-[#2A1C19] dark:text-white">
                        {role.name}
                      </h3>
                    </div>
                    <span className="text-[11px] font-semibold text-stone-500 tabular-nums">
                      {role.permissions.length} perms
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    {role.description}
                  </p>
                  <div className="pt-1 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-stone-500">
                    {role.permissions.slice(0, 5).map((p) => (
                      <span key={p}>· {p.replace(/_/g, ' ')}</span>
                    ))}
                    {role.permissions.length > 5 && (
                      <span className="font-semibold text-[#B43E46] dark:text-[#F4A259]">
                        +{role.permissions.length - 5} more
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-stone-100 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewRole(false);
                      setEditingRole({
                        id: role.id,
                        name: role.name,
                        description: role.description,
                        permissions: [...role.permissions],
                        isSystem: role.isSystem,
                      });
                    }}
                    className="text-xs font-semibold text-[#B43E46] dark:text-[#F4A259] hover:underline cursor-pointer"
                  >
                    Customize Permissions
                  </button>
                  {!role.isSystem && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: `Delete Role "${role.name}"?`,
                          description: 'Custom role will be permanently deleted.',
                          confirmLabel: 'Delete Role',
                          danger: true,
                          onConfirm: async () => {
                            await deleteDoc(doc(db, 'adminRoles', role.id));
                            await recordAuditLog({
                              actorUid: adminUid,
                              actorEmail: adminEmail,
                              actorRole: adminRoleName,
                              action: 'DELETE_ADMIN_ROLE',
                              targetType: 'adminRole',
                              targetId: role.id,
                              summary: `Deleted custom role ${role.name}`,
                            });
                            setConfirmState(null);
                            onNotify('success', `Deleted role ${role.name}.`);
                          },
                        })
                      }
                      className="text-xs font-semibold text-[#E86F52] hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Role Permissions Modal */}
      {editingRole && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveRole}
            className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 my-8"
          >
            <h3 className="text-base font-bold text-[#2A1C19] dark:text-white">
              {isNewRole ? 'Create Custom Admin Role' : `Customize Role: ${editingRole.name}`}
            </h3>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Role Name
                </label>
                <input
                  type="text"
                  required
                  value={editingRole.name}
                  onChange={(e) => setEditingRole({ ...editingRole, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Role ID
                </label>
                <input
                  type="text"
                  required
                  disabled={!isNewRole}
                  value={editingRole.id}
                  onChange={(e) => setEditingRole({ ...editingRole, id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm font-mono disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Description
              </label>
              <input
                type="text"
                value={editingRole.description}
                onChange={(e) => setEditingRole({ ...editingRole, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>

            <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
              {(
                [
                  'Analytics & Users',
                  'Pricing & Billing',
                  'Moderation & Support',
                  'Platform & Security',
                ] as const
              ).map((grp) => (
                <div key={grp} className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[#B43E46] dark:text-[#F4A259]">
                    {grp}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {ALL_ADMIN_PERMISSIONS.filter((p) => p.group === grp).map((perm) => {
                      const checked = editingRole.permissions.includes(perm.key);
                      return (
                        <label
                          key={perm.key}
                          className="flex items-center gap-2 p-2 rounded-lg border border-stone-200 dark:border-white/10 text-xs cursor-pointer hover:bg-stone-50 dark:hover:bg-white/5"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...editingRole.permissions, perm.key]
                                : editingRole.permissions.filter((k) => k !== perm.key);
                              setEditingRole({ ...editingRole, permissions: next });
                            }}
                            className="accent-[#B43E46]"
                          />
                          <span>{perm.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRole(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                Save Role
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUBVIEW 2: Admin Staff Assignments */}
      {subView === 'admins' && canManageRoles && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAssignAdminUser}
            className="lg:col-span-5 bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl p-6 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#B43E46]" />
              <h3 className="font-bold text-sm text-[#2A1C19] dark:text-white">
                Assign Administrative Staff
              </h3>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Firebase User UID
              </label>
              <input
                type="text"
                required
                value={assignUid}
                onChange={(e) => setAssignUid(e.target.value)}
                placeholder="Paste verified user UID"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Verified Email
              </label>
              <input
                type="email"
                required
                value={assignEmail}
                onChange={(e) => setAssignEmail(e.target.value)}
                placeholder="staff@cottage.app"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Display Name
              </label>
              <input
                type="text"
                value={assignName}
                onChange={(e) => setAssignName(e.target.value)}
                placeholder="e.g. Selamawit K."
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                RBAC Role
              </label>
              <select
                value={assignRoleId}
                onChange={(e) => setAssignRoleId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              >
                {effectiveRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.permissions.length} perms)
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-stone-700 dark:text-stone-200 cursor-pointer">
              <input
                type="checkbox"
                checked={assignStepUp}
                onChange={(e) => setAssignStepUp(e.target.checked)}
                className="accent-[#B43E46]"
              />
              Require step-up phrase verification for sensitive actions
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              Grant Admin Role
            </button>
          </form>

          <div className="lg:col-span-7 bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl p-6 space-y-4">
            <h3 className="font-bold text-sm text-[#2A1C19] dark:text-white">
              Authorized Admin Accounts
            </h3>
            <div className="space-y-3">
              {adminUsers.length === 0 ? (
                <p className="text-xs text-stone-500">
                  Only Bootstrap Super Admins are currently active. Add delegated Finance, Moderator, Support, or SEO roles on the left.
                </p>
              ) : (
                adminUsers.map((au) => (
                  <div
                    key={au.uid}
                    className="p-4 rounded-xl border border-stone-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#2A1C19] dark:text-white">
                        {au.displayName} ·{' '}
                        <span className="text-[#B43E46] dark:text-[#F4A259]">{au.roleName}</span>
                      </div>
                      <div className="text-xs text-stone-500">
                        {au.email} · UID: <span className="font-mono">{au.uid}</span> ·{' '}
                        {au.isActive ? 'Active' : 'Disabled'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: `Revoke Admin Access for ${au.email}?`,
                          description: 'This user will immediately lose all admin permissions.',
                          confirmLabel: 'Revoke Access',
                          danger: true,
                          requirePhrase: 'REVOKE ADMIN',
                          onConfirm: async () => {
                            await deleteDoc(doc(db, 'adminUsers', au.uid));
                            await recordAuditLog({
                              actorUid: adminUid,
                              actorEmail: adminEmail,
                              actorRole: adminRoleName,
                              action: 'REVOKE_ADMIN_USER',
                              targetType: 'adminUser',
                              targetId: au.uid,
                              summary: `Revoked ${au.roleName} from ${au.email}`,
                            });
                            setConfirmState(null);
                            onNotify('success', `Revoked admin access for ${au.email}.`);
                          },
                        })
                      }
                      className="p-2 rounded-lg text-stone-400 hover:text-[#E86F52] cursor-pointer"
                      aria-label="Revoke admin user"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW 3: Immutable Audit Logs */}
      {subView === 'audit' && canViewAuditLogs && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search audit logs by actor email, action, summary, or target ID..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#2A1C19] text-sm"
                />
              </div>
              <select
                value={auditTypeFilter}
                onChange={(e) => setAuditTypeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#2A1C19] text-xs font-semibold"
              >
                <option value="all">All Target Types</option>
                <option value="pricingPlan">Pricing Plans</option>
                <option value="coupon">Coupons</option>
                <option value="payment">Payments</option>
                <option value="refund">Refunds</option>
                <option value="subscription">Subscriptions</option>
                <option value="paymentGateway">Gateways</option>
                <option value="platformSettings">Platform Settings</option>
                <option value="adminRole">RBAC Roles</option>
                <option value="adminUser">Admin Users</option>
                <option value="user">Users</option>
                <option value="report">Safety Reports</option>
                <option value="supportTicket">Support Tickets</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `cottage-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['Date', 'Actor', 'Role', 'Action', 'TargetType', 'TargetId', 'Summary', 'OldValue', 'NewValue'],
                  filteredLogs.map((l) => [
                    toDateObj(l.createdAt)?.toISOString() || '',
                    l.actorEmail,
                    l.actorRole,
                    l.action,
                    l.targetType,
                    l.targetId,
                    l.summary,
                    l.oldValue || '',
                    l.newValue || '',
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#2A1C19] text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Audit CSV
            </button>
          </div>

          <div className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl divide-y divide-stone-100 dark:divide-white/5">
            {filteredLogs.length === 0 ? (
              <div className="p-10 text-center text-sm text-stone-500">
                <History className="w-6 h-6 mx-auto mb-2 text-stone-400" />
                No matching audit events recorded yet.
              </div>
            ) : (
              filteredLogs.map((log) => (
                <div key={log.id} className="p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-[#B43E46] dark:text-[#F4A259]">
                        {log.action}
                      </span>
                      <span className="text-stone-400">·</span>
                      <span className="text-stone-600 dark:text-stone-300 font-medium">
                        {log.actorEmail} ({log.actorRole})
                      </span>
                    </div>
                    <span className="text-[11px] text-stone-500 tabular-nums">
                      {toDateObj(log.createdAt)?.toLocaleString() || 'Just now'}
                    </span>
                  </div>
                  <p className="text-sm text-[#2A1C19] dark:text-white">{log.summary}</p>
                  {(log.oldValue || log.newValue) && (
                    <div className="grid sm:grid-cols-2 gap-2 pt-1 text-[11px] font-mono">
                      {log.oldValue && (
                        <div className="p-2 rounded-lg bg-[#FBF8F5] dark:bg-white/5 text-stone-600 dark:text-stone-300 break-all">
                          OLD: {log.oldValue}
                        </div>
                      )}
                      {log.newValue && (
                        <div className="p-2 rounded-lg bg-[#FBF8F5] dark:bg-white/5 text-stone-600 dark:text-stone-300 break-all">
                          NEW: {log.newValue}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {confirmState && (
        <ConfirmDialog
          isOpen={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          danger={confirmState.danger}
          requirePhrase={confirmState.requirePhrase}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
};
