import React, { useEffect, useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from '../utils/localDataStore';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CallSession } from '../types';

interface CallCenterProps {
  currentUserUid: string;
  activeCall: CallSession | null;
  onEndCallLocal: () => void;
}

export const CallCenter: React.FC<CallCenterProps> = ({
  currentUserUid,
  activeCall,
  onEndCallLocal,
}) => {
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [connectionState, setConnectionState] = useState('Connecting...');

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const isCaller = activeCall?.callerId === currentUserUid;
  const peerName = isCaller
    ? activeCall?.calleeName || 'Member'
    : activeCall?.callerName || 'Member';
  const peerPhoto = isCaller ? activeCall?.calleePhoto : activeCall?.callerPhoto;

  useEffect(() => {
    if (!activeCall || activeCall.status !== 'active') {
      setElapsedSeconds(0);
      return;
    }
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [activeCall?.callId, activeCall?.status]);

  useEffect(() => {
    if (!activeCall) return;
    let cancelled = false;

    const setupWebRTC = async () => {
      try {
        const rtcRes = await fetch('/api/rtc-config');
        const rtcData = (await rtcRes.json()) as { iceServers?: RTCIceServer[] };
        const pc = new RTCPeerConnection({
          iceServers: rtcData.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }],
        });
        pcRef.current = pc;

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: activeCall.callType === 'video',
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        pc.ontrack = (event) => {
          if (remoteVideoRef.current && event.streams[0]) {
            remoteVideoRef.current.srcObject = event.streams[0];
          }
        };

        pc.onconnectionstatechange = () => {
          setConnectionState(pc.connectionState);
        };

        if (isCaller && !activeCall.offer) {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await updateDoc(doc(db, 'calls', activeCall.callId), {
            offer: JSON.stringify(offer),
            updatedAt: serverTimestamp(),
          });
          setConnectionState('Ringing...');
        } else if (!isCaller && activeCall.status === 'active' && activeCall.offer && !pc.currentRemoteDescription) {
          const parsedOffer = JSON.parse(activeCall.offer) as RTCSessionDescriptionInit;
          await pc.setRemoteDescription(new RTCSessionDescription(parsedOffer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await updateDoc(doc(db, 'calls', activeCall.callId), {
            answer: JSON.stringify(answer),
            updatedAt: serverTimestamp(),
          });
          setConnectionState('Connected');
        }
      } catch {
        setConnectionState('Media device permission needed');
      }
    };

    void setupWebRTC();

    return () => {
      cancelled = true;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      pcRef.current?.close();
    };
  }, [activeCall?.callId, activeCall?.status]);

  // Apply remote answer when caller receives it
  useEffect(() => {
    if (!activeCall || !isCaller || !activeCall.answer || !pcRef.current) return;
    if (pcRef.current.currentRemoteDescription) return;
    try {
      const parsedAnswer = JSON.parse(activeCall.answer) as RTCSessionDescriptionInit;
      void pcRef.current.setRemoteDescription(new RTCSessionDescription(parsedAnswer));
      setConnectionState('Connected');
    } catch {
      // ignore invalid SDP
    }
  }, [activeCall?.answer, isCaller]);

  if (!activeCall) return null;

  const handleAccept = async () => {
    try {
      await updateDoc(doc(db, 'calls', activeCall.callId), {
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `calls/${activeCall.callId}`);
    }
  };

  const handleDeclineOrEnd = async () => {
    try {
      if (activeCall.status !== 'ended' && activeCall.status !== 'declined') {
        await updateDoc(doc(db, 'calls', activeCall.callId), {
          status: !isCaller && activeCall.status === 'ringing' ? 'declined' : 'ended',
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Ignore if already ended
    } finally {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      pcRef.current?.close();
      onEndCallLocal();
    }
  };

  const toggleMic = () => {
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = micMuted;
    });
    setMicMuted(!micMuted);
  };

  const toggleCam = () => {
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = camOff;
    });
    setCamOff(!camOff);
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Incoming Ringing Banner for Callee
  if (!isCaller && activeCall.status === 'ringing') {
    return (
      <div className="fixed bottom-6 right-6 z-50 bg-[#261B18] text-white rounded-2xl border border-[#F4A259]/30 p-5 shadow-2xl w-80 space-y-4">
        <div className="flex items-center gap-3">
          <img
            src={peerPhoto || '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'}
            alt={peerName}
            className="w-12 h-12 rounded-xl object-cover"
          />
          <div>
            <div className="text-xs text-amber-300 font-semibold">
              Incoming {activeCall.callType === 'video' ? 'Video' : 'Voice'} Call
            </div>
            <div className="text-base font-bold">{peerName}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDeclineOrEnd}
            className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            Decline
          </button>
          <button
            type="button"
            onClick={handleAccept}
            className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Phone className="w-4 h-4" />
            Accept
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#1A1210]/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#261B18] border border-white/15 rounded-3xl max-w-3xl w-full overflow-hidden text-white shadow-2xl">
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="text-sm font-bold">{peerName}</div>
            <div className="text-xs text-stone-400 tabular-nums">
              {activeCall.status === 'active'
                ? `${connectionState} · ${formatDuration(elapsedSeconds)}`
                : 'Calling...'}
            </div>
          </div>
          <span className="text-xs font-semibold text-[#F4A259] uppercase">
            {activeCall.callType} Call
          </span>
        </div>

        <div className="relative bg-black aspect-video flex items-center justify-center">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className={`w-full h-full object-cover ${activeCall.callType === 'audio' ? 'hidden' : ''}`}
          />
          {activeCall.callType === 'audio' && (
            <div className="text-center space-y-3">
              <img
                src={peerPhoto || '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'}
                alt={peerName}
                className="w-24 h-24 rounded-full object-cover mx-auto border-2 border-white/20"
              />
              <div className="text-lg font-bold">{peerName}</div>
            </div>
          )}
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className={`w-36 aspect-video rounded-xl object-cover border border-white/25 absolute bottom-4 right-4 bg-[#1A1210] ${
              activeCall.callType === 'audio' ? 'hidden' : ''
            }`}
          />
        </div>

        <div className="p-5 flex items-center justify-center gap-4 bg-[#261B18]">
          <button
            type="button"
            onClick={toggleMic}
            className={`p-3.5 rounded-full cursor-pointer ${
              micMuted ? 'bg-rose-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
            aria-label="Toggle microphone"
          >
            {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
          {activeCall.callType === 'video' && (
            <button
              type="button"
              onClick={toggleCam}
              className={`p-3.5 rounded-full cursor-pointer ${
                camOff ? 'bg-rose-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
              aria-label="Toggle camera"
            >
              {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>
          )}
          <button
            type="button"
            onClick={handleDeclineOrEnd}
            className="px-6 py-3.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <PhoneOff className="w-5 h-5" />
            End Call
          </button>
        </div>
      </div>
    </div>
  );
};
