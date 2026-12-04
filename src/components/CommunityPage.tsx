import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Heart, ImagePlus, Loader2, MessageCircle, Send, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CommunityPost, PostComment, PublicProfile } from '../types';
import { uploadUserFileToFirebase } from '../utils/firebaseFiles';

interface CommunityPageProps {
  currentUserUid: string;
  myProfile: PublicProfile | null;
}

export const CommunityPage: React.FC<CommunityPageProps> = ({ currentUserUid, myProfile }) => {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [caption, setCaption] = useState('');
  const [category, setCategory] = useState<CommunityPost['category']>('culture');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<CommunityPost['mediaType']>('text');
  const [posting, setPosting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = query(collection(db, 'community_posts'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPosts(snap.docs.map((d) => d.data() as CommunityPost));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'community_posts')
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!openCommentsId) {
      setComments([]);
      return;
    }
    const path = `community_posts/${openCommentsId}/comments`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => setComments(snap.docs.map((d) => d.data() as PostComment)),
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return () => unsub();
  }, [openCommentsId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);
    setUploadError('');
    try {
      const uploaded = await uploadUserFileToFirebase(file, {
        category: 'community_media',
        onProgress: setUploadProgress,
      });
      setMediaUrl(uploaded.downloadUrl);
      setMediaType(uploaded.mediaType === 'video' ? 'video' : 'image');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim() || posting) return;
    setPosting(true);
    try {
      const postRef = doc(collection(db, 'community_posts'));
      await setDoc(postRef, {
        id: postRef.id,
        authorId: currentUserUid,
        authorName: myProfile?.displayName || 'Member',
        authorPhoto:
          myProfile?.photoUrl ||
          '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png',
        authorCountry: myProfile?.country || 'Global',
        caption: caption.trim().slice(0, 1200),
        mediaUrl: mediaUrl || '',
        mediaType: mediaUrl ? mediaType : 'text',
        category,
        likesCount: 0,
        commentsCount: 0,
        createdAt: serverTimestamp(),
      });
      setCaption('');
      setMediaUrl('');
      setMediaType('text');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'community_posts');
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (postId: string) => {
    try {
      await updateDoc(doc(db, 'community_posts', postId), {
        likesCount: increment(1),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `community_posts/${postId}`);
    }
  };

  const handleAddComment = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      const commentRef = doc(collection(db, `community_posts/${postId}/comments`));
      await setDoc(commentRef, {
        id: commentRef.id,
        postId,
        authorId: currentUserUid,
        authorName: myProfile?.displayName || 'Member',
        text: commentText.trim().slice(0, 600),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'community_posts', postId), {
        commentsCount: increment(1),
      });
      setCommentText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `community_posts/${postId}/comments`);
    }
  };

  const stories = posts.filter((p) => p.category === 'story');

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#2A1C19]">Community Stories & Feed</h1>
        <p className="text-sm text-stone-600">
          Share 24-hour moments, travel notes, cultural meetups, and language exchange tips.
        </p>
      </div>

      {/* 24h Stories Strip */}
      {stories.length > 0 && (
        <div className="flex items-center gap-4 overflow-x-auto pb-2">
          {stories.map((st) => (
            <div key={st.id} className="w-28 shrink-0 text-center space-y-1.5">
              <div className="w-20 h-20 mx-auto rounded-2xl p-0.5 bg-gradient-to-tr from-[#B43E46] to-[#F4A259]">
                <img
                  src={
                    st.mediaUrl ||
                    st.authorPhoto ||
                    '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
                  }
                  alt={st.authorName}
                  className="w-full h-full object-cover rounded-[14px] border-2 border-white"
                />
              </div>
              <div className="text-xs font-semibold text-[#2A1C19] truncate">{st.authorName}</div>
            </div>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleCreatePost}
        className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4"
      >
        <textarea
          rows={3}
          maxLength={1200}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Share a story, travel destination, or cultural question..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E46]"
        />

        {uploadError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
            {uploadError}
          </div>
        )}

        {mediaUrl && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 font-medium">
            <span>Attached {mediaType} uploaded to Firebase Storage and ready to publish.</span>
            <button
              type="button"
              onClick={() => {
                setMediaUrl('');
                setMediaType('text');
              }}
              aria-label="Remove attached media"
              className="p-1 rounded-lg hover:bg-emerald-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60 cursor-pointer"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#B43E46]" />
              ) : (
                <ImagePlus className="w-4 h-4" />
              )}
              {uploading ? `Uploading ${uploadProgress}%...` : 'Photo / Video'}
            </button>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CommunityPost['category'])}
              className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 bg-white"
            >
              <option value="culture">Culture</option>
              <option value="story">24h Story</option>
              <option value="travel">Travel</option>
              <option value="language">Language Exchange</option>
              <option value="meetup">Meetup</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={posting || !caption.trim()}
            className="px-5 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-bold hover:bg-[#963138] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Publish
          </button>
        </div>
      </form>

      {/* Feed */}
      <div className="space-y-5">
        {posts.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center text-sm text-stone-500">
            No community posts yet. Publish the first story above!
          </div>
        ) : (
          posts.map((post) => (
            <article
              key={post.id}
              className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={
                      post.authorPhoto ||
                      '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
                    }
                    alt={post.authorName}
                    className="w-10 h-10 rounded-xl object-cover border border-stone-200"
                  />
                  <div>
                    <div className="text-sm font-bold text-[#2A1C19]">{post.authorName}</div>
                    <div className="text-xs text-stone-500">
                      {post.authorCountry || 'Global'} · {post.category}
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-sm text-[#2A1C19] leading-relaxed whitespace-pre-wrap">
                {post.caption}
              </p>

              {post.mediaUrl && post.mediaType === 'image' && (
                <img
                  src={post.mediaUrl}
                  alt={post.authorName}
                  className="w-full max-h-96 object-cover rounded-xl border border-stone-100"
                />
              )}
              {post.mediaUrl && post.mediaType === 'video' && (
                <video src={post.mediaUrl} controls className="w-full max-h-96 rounded-xl" />
              )}

              <div className="flex items-center gap-6 pt-2 border-t border-stone-100 text-xs font-semibold text-stone-600">
                <button
                  type="button"
                  onClick={() => handleLike(post.id)}
                  className="inline-flex items-center gap-1.5 hover:text-[#B43E46] cursor-pointer tabular-nums"
                >
                  <Heart className="w-4 h-4" />
                  {post.likesCount} Likes
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setOpenCommentsId((cur) => (cur === post.id ? null : post.id))
                  }
                  className="inline-flex items-center gap-1.5 hover:text-[#C84B31] cursor-pointer tabular-nums"
                >
                  <MessageCircle className="w-4 h-4" />
                  {post.commentsCount} Comments
                </button>
              </div>

              {openCommentsId === post.id && (
                <div className="pt-3 border-t border-stone-100 space-y-3">
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {comments.map((c) => (
                      <div key={c.id} className="bg-[#FBF8F5] rounded-xl px-3 py-2 text-xs">
                        <span className="font-bold text-[#2A1C19]">{c.authorName}: </span>
                        <span className="text-stone-700">{c.text}</span>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={(e) => handleAddComment(e, post.id)} className="flex gap-2">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Write a comment..."
                      className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer"
                    >
                      Reply
                    </button>
                  </form>
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
};
