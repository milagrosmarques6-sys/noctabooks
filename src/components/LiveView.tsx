import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Crown,
  Flag,
  Lock,
  MessageCircleQuestion,
  Mic,
  MicOff,
  Play,
  Plus,
  Radio,
  Send,
  Sparkles,
  Star,
  StopCircle,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { LiveMessage, LiveRoom, Novel } from '../types';
import {
  cleanupLiveRoomInFirestore,
  COLLECTIONS,
  emailToDocId,
  handleFirestoreError,
  OperationType,
  stripUndefined,
} from '../utils/firestoreSync';
import {
  COMMENT_MODERATION_REMINDER,
  moderateCommentText,
} from '../utils/commentModeration';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

interface LiveViewProps {
  rooms: LiveRoom[];
  novels?: Novel[];
  initialMessages: LiveMessage[];
  userName: string;
  userEmail?: string;
  userIsFounder?: boolean;
  isCreator?: boolean;
  onCreateRoom: (room: LiveRoom) => void;
  onEndRoom?: (roomId: string) => void;
  onReportComment?: (msgId: string, authorName: string, excerpt: string) => void;
  onAccountSuspended?: (law: string, reason: string) => void;
}

export const LiveView: React.FC<LiveViewProps> = ({
  rooms,
  novels = [],
  initialMessages,
  userName,
  userEmail = '',
  userIsFounder = false,
  isCreator = false,
  onCreateRoom,
  onEndRoom,
  onReportComment,
  onAccountSuspended,
}) => {
  const activeRooms = useMemo(
    () =>
      rooms
        .filter((r) => r.status !== 'Finalizada')
        .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)),
    [rooms],
  );

  const [enteredRoomId, setEnteredRoomId] = useState<string | null>(null);
  const [joinNonce, setJoinNonce] = useState(0);
  const [messages, setMessages] = useState<LiveMessage[]>(initialMessages);
  const [liveViewerCount, setLiveViewerCount] = useState<number | null>(null);
  const [inputText, setInputText] = useState('');
  const [isQuestion, setIsQuestion] = useState(false);

  // Create room form state
  const [showNewRoom, setShowNewRoom] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newMode, setNewMode] = useState<'Video' | 'Audio'>('Video');
  const [newPrivacy, setNewPrivacy] = useState<'Pública' | 'Club de Fans'>('Pública');

  // WebRTC Host & Spectator state
  const [camEnabled, setCamEnabled] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [mediaReadyVersion, setMediaReadyVersion] = useState(0);
  const [hasLocalVideo, setHasLocalVideo] = useState(false);
  const [connectedPeersCount, setConnectedPeersCount] = useState(0);

  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  const [needsUnmute, setNeedsUnmute] = useState(false);
  const [isMutedViewer, setIsMutedViewer] = useState(false);
  const [rtcStatus, setRtcStatus] = useState<
    'idle' | 'connecting' | 'connected' | 'disconnected' | 'failed'
  >('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const hostPeersRef = useRef<
    Map<
      string,
      {
        pc: RTCPeerConnection;
        unsubDoc: () => void;
        unsubIce: () => void;
        pendingIce: RTCIceCandidateInit[];
      }
    >
  >(new Map());
  const chatEndRef = useRef<HTMLDivElement>(null);

  const enteredRoom = useMemo(
    () => (enteredRoomId ? activeRooms.find((r) => r.id === enteredRoomId) ?? null : null),
    [activeRooms, enteredRoomId],
  );

  const roomMessages = useMemo(
    () => (enteredRoom ? messages.filter((m) => m.roomId === enteredRoom.id) : []),
    [messages, enteredRoom],
  );
  const highlightedQuestions = roomMessages.filter((m) => m.isHighlighted);
  const questionQueue = roomMessages.filter((m) => m.isQuestion);

  const viewerDocId = useMemo(
    () =>
      userEmail.trim()
        ? emailToDocId(userEmail)
        : `guest_${userName.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 24) || 'anon'}`,
    [userEmail, userName],
  );

  const isRoomHost = (room: LiveRoom) => {
    const cleanUserEmail = userEmail.trim().toLowerCase();
    const cleanHostEmail = (room.hostEmail || '').trim().toLowerCase();
    if (cleanUserEmail && cleanHostEmail) {
      return cleanUserEmail === cleanHostEmail;
    }
    return room.hostName.trim().toLowerCase() === userName.trim().toLowerCase();
  };

  const canModerateRoom = (room: LiveRoom) => isCreator || isRoomHost(room);
  const isHost = enteredRoom ? isRoomHost(enteredRoom) : false;

  const stopLocalMedia = () => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    setHasLocalVideo(false);
    setMediaReadyVersion(0);
  };

  const closeAllHostPeers = () => {
    hostPeersRef.current.forEach((entry) => {
      try {
        entry.unsubDoc();
        entry.unsubIce();
        entry.pc.close();
      } catch {
        // ignore
      }
    });
    hostPeersRef.current.clear();
    setConnectedPeersCount(0);
  };

  const enterRoom = (roomId: string) => {
    setErrorMsg(null);
    setHasRemoteStream(false);
    setRemoteHasVideo(false);
    setNeedsUnmute(false);
    setIsMutedViewer(false);
    setRtcStatus('idle');
    setJoinNonce((n) => n + 1);
    setEnteredRoomId(roomId);
  };

  const exitRoom = () => {
    const leavingRoomId = enteredRoom?.id;
    const prevCount = liveViewerCount;
    stopLocalMedia();
    closeAllHostPeers();
    remoteStreamRef.current = null;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    setHasRemoteStream(false);
    setRemoteHasVideo(false);
    setNeedsUnmute(false);
    setIsMutedViewer(false);
    setRtcStatus('idle');
    setErrorMsg(null);
    setEnteredRoomId(null);
    if (leavingRoomId && prevCount !== null) {
      updateDoc(doc(db, COLLECTIONS.LIVE_ROOMS, leavingRoomId), {
        viewersCount: Math.max(0, prevCount - 1),
      }).catch(() => {});
    }
  };

  const handleEndLiveRoom = async (room: LiveRoom) => {
    const roomId = room.id;
    stopLocalMedia();
    closeAllHostPeers();
    setErrorMsg(null);
    setEnteredRoomId(null);
    await cleanupLiveRoomInFirestore(roomId);
    onEndRoom?.(roomId);
  };

  // Real-time Firestore onSnapshot listener for live chat & active viewers while inside a room
  useEffect(() => {
    if (!enteredRoom?.id) {
      setMessages([]);
      setLiveViewerCount(null);
      return;
    }

    const roomId = enteredRoom.id;
    const messagesPath = `${COLLECTIONS.LIVE_ROOMS}/${roomId}/messages`;
    const viewersPath = `${COLLECTIONS.LIVE_ROOMS}/${roomId}/viewers`;

    const unsubMessages = onSnapshot(
      collection(db, COLLECTIONS.LIVE_ROOMS, roomId, 'messages'),
      (snapshot) => {
        const synced: LiveMessage[] = [];
        snapshot.forEach((docSnap) => {
          synced.push(docSnap.data() as LiveMessage);
        });
        synced.sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));
        setMessages(synced);
      },
      (err) => {
        setErrorMsg('No se pudo sincronizar el chat en vivo con Firestore.');
        try {
          handleFirestoreError(err, OperationType.LIST, messagesPath);
        } catch {
          // Diagnostic logged
        }
      },
    );

    const viewerRef = doc(db, COLLECTIONS.LIVE_ROOMS, roomId, 'viewers', viewerDocId);
    setDoc(viewerRef, {
      name: userName,
      joinedAt: Date.now(),
    }).catch(() => {});

    const unsubViewers = onSnapshot(
      collection(db, COLLECTIONS.LIVE_ROOMS, roomId, 'viewers'),
      (snapshot) => {
        const count = Math.max(1, snapshot.size);
        setLiveViewerCount(count);
        updateDoc(doc(db, COLLECTIONS.LIVE_ROOMS, roomId), { viewersCount: count }).catch(() => {});
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, viewersPath);
        } catch {
          // Diagnostic logged
        }
      },
    );

    return () => {
      unsubMessages();
      unsubViewers();
      deleteDoc(viewerRef).catch(() => {});
    };
  }, [enteredRoom?.id, viewerDocId, userName]);

  // Auto-scroll chat to latest message when inside the room
  useEffect(() => {
    if (!enteredRoom?.id) return;
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [roomMessages.length, enteredRoom?.id]);

  // HOST MODE: Automatically capture camera & microphone on entering own live room
  useEffect(() => {
    if (!enteredRoom?.id || !isHost) {
      stopLocalMedia();
      return;
    }

    let cancelled = false;
    const wantVideo = enteredRoom.mode === 'Video';

    const startCapture = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg('Tu navegador no admite captura de cámara o micrófono para transmitir.');
        return;
      }
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: wantVideo ? { facingMode: 'user' } : false,
            audio: true,
          });
        } catch {
          // Fallback to audio-only if camera hardware is missing or blocked
          stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
          if (!cancelled && wantVideo) {
            setErrorMsg(
              'No se detectó cámara disponible; estás transmitiendo audio en vivo.',
            );
          }
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = stream;
        const videoTracks = stream.getVideoTracks();
        const audioTracks = stream.getAudioTracks();
        setHasLocalVideo(videoTracks.length > 0);
        setCamEnabled(videoTracks.some((t) => t.enabled));
        setMicEnabled(audioTracks.some((t) => t.enabled));
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play().catch(() => {});
        }
        setMediaReadyVersion((v) => v + 1);
      } catch {
        if (!cancelled) {
          setErrorMsg(
            'Permití el acceso a la cámara y al micrófono en tu navegador para transmitir en vivo.',
          );
        }
      }
    };

    startCapture();

    return () => {
      cancelled = true;
      stopLocalMedia();
    };
  }, [enteredRoom?.id, enteredRoom?.mode, isHost]);

  // Ensure localVideoRef stays attached if DOM updates
  useEffect(() => {
    if (isHost && localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [isHost, mediaReadyVersion, hasLocalVideo]);

  // HOST MODE: WebRTC signaling listener (creates 1 RTCPeerConnection per spectator via Firestore)
  useEffect(() => {
    if (!enteredRoom?.id || !isHost || mediaReadyVersion === 0 || !localStreamRef.current) {
      closeAllHostPeers();
      return;
    }

    const roomId = enteredRoom.id;
    let cancelled = false;

    const updatePeerCount = () => {
      const connected = Array.from(hostPeersRef.current.values()).filter(
        (p) => p.pc.connectionState === 'connected' || p.pc.iceConnectionState === 'connected',
      ).length;
      setConnectedPeersCount(connected);
    };

    const cleanupPeer = (sessionId: string) => {
      const existing = hostPeersRef.current.get(sessionId);
      if (!existing) return;
      try {
        existing.unsubDoc();
        existing.unsubIce();
        existing.pc.close();
      } catch {
        // ignore
      }
      hostPeersRef.current.delete(sessionId);
      updatePeerCount();
    };

    const unsubSignaling = onSnapshot(
      collection(db, COLLECTIONS.LIVE_ROOMS, roomId, 'signaling'),
      (snapshot) => {
        if (cancelled) return;
        const activeSessionIds = new Set<string>();
        snapshot.forEach((d) => activeSessionIds.add(d.id));

        // Remove connections for spectators who exited
        Array.from(hostPeersRef.current.keys()).forEach((sessionId) => {
          if (!activeSessionIds.has(sessionId)) {
            cleanupPeer(sessionId);
          }
        });

        snapshot.forEach((docSnap) => {
          const sessionId = docSnap.id;
          const sigData = docSnap.data() as {
            status?: string;
            offer?: RTCSessionDescriptionInit;
          };
          if (hostPeersRef.current.has(sessionId)) return;
          if (sigData?.status !== 'waiting') return;
          const stream = localStreamRef.current;
          if (!stream) return;

          const pc = new RTCPeerConnection(RTC_CONFIG);
          stream.getTracks().forEach((track) => {
            pc.addTrack(track, stream);
          });

          const peerRecord = {
            pc,
            unsubDoc: () => {},
            unsubIce: () => {},
            pendingIce: [] as RTCIceCandidateInit[],
          };
          hostPeersRef.current.set(sessionId, peerRecord);

          pc.onicecandidate = (event) => {
            if (!event.candidate || cancelled) return;
            addDoc(
              collection(
                db,
                COLLECTIONS.LIVE_ROOMS,
                roomId,
                'signaling',
                sessionId,
                'hostCandidates',
              ),
              event.candidate.toJSON(),
            ).catch(() => {});
          };

          pc.onconnectionstatechange = () => {
            updatePeerCount();
            if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
              cleanupPeer(sessionId);
            }
          };
          pc.oniceconnectionstatechange = updatePeerCount;

          const sigDocRef = doc(db, COLLECTIONS.LIVE_ROOMS, roomId, 'signaling', sessionId);
          peerRecord.unsubDoc = onSnapshot(sigDocRef, async (answerSnap) => {
            if (cancelled || !answerSnap.exists()) return;
            const latest = answerSnap.data() as { answer?: RTCSessionDescriptionInit };
            if (
              latest?.answer &&
              !pc.currentRemoteDescription &&
              pc.signalingState === 'have-local-offer'
            ) {
              try {
                await pc.setRemoteDescription(new RTCSessionDescription(latest.answer));
                const queued = peerRecord.pendingIce.splice(0);
                for (const cand of queued) {
                  await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                }
              } catch {
                // Ignore race condition on closed peer
              }
            }
          });

          peerRecord.unsubIce = onSnapshot(
            collection(
              db,
              COLLECTIONS.LIVE_ROOMS,
              roomId,
              'signaling',
              sessionId,
              'viewerCandidates',
            ),
            (iceSnap) => {
              if (cancelled) return;
              iceSnap.docChanges().forEach((change) => {
                if (change.type !== 'added') return;
                const cand = change.doc.data() as RTCIceCandidateInit;
                if (pc.remoteDescription) {
                  pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                } else {
                  peerRecord.pendingIce.push(cand);
                }
              });
            },
          );

          pc.createOffer()
            .then((offer) => pc.setLocalDescription(offer).then(() => offer))
            .then((offer) => {
              if (cancelled) return;
              return setDoc(
                sigDocRef,
                {
                  offer: { type: offer.type, sdp: offer.sdp },
                  status: 'offered',
                  updatedAt: Date.now(),
                },
                { merge: true },
              );
            })
            .catch(() => {
              cleanupPeer(sessionId);
            });
        });
      },
      () => {
        if (!cancelled) {
          setErrorMsg('No se pudo abrir la señalización WebRTC con Firestore.');
        }
      },
    );

    return () => {
      cancelled = true;
      unsubSignaling();
      closeAllHostPeers();
    };
  }, [enteredRoom?.id, isHost, mediaReadyVersion]);

  // SPECTATOR MODE: Automatically connect to Host via WebRTC + Firestore signaling
  useEffect(() => {
    if (!enteredRoom?.id || isHost) {
      return;
    }

    const roomId = enteredRoom.id;
    const sessionId = `${viewerDocId}_${joinNonce}`;
    let cancelled = false;
    setRtcStatus('connecting');
    setHasRemoteStream(false);
    setRemoteHasVideo(false);

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const remoteStream = new MediaStream();
    remoteStreamRef.current = remoteStream;
    const pendingHostIce: RTCIceCandidateInit[] = [];

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }

    pc.ontrack = (event) => {
      if (cancelled) return;
      event.streams[0]?.getTracks().forEach((track) => {
        if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
          remoteStream.addTrack(track);
        }
      });
      if (event.track && !remoteStream.getTracks().some((t) => t.id === event.track.id)) {
        remoteStream.addTrack(event.track);
      }

      const hasVideoTrack = remoteStream
        .getVideoTracks()
        .some((t) => t.readyState === 'live');
      setRemoteHasVideo(hasVideoTrack);
      setHasRemoteStream(true);

      const videoEl = remoteVideoRef.current;
      if (videoEl) {
        videoEl.srcObject = remoteStream;
        videoEl.muted = false;
        videoEl
          .play()
          .then(() => {
            if (!cancelled) {
              setNeedsUnmute(false);
              setIsMutedViewer(false);
            }
          })
          .catch(() => {
            // Mobile/desktop browsers may block autoplay with sound until user taps
            videoEl.muted = true;
            if (!cancelled) {
              setNeedsUnmute(true);
              setIsMutedViewer(true);
            }
            videoEl.play().catch(() => {});
          });
      }
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate || cancelled) return;
      addDoc(
        collection(
          db,
          COLLECTIONS.LIVE_ROOMS,
          roomId,
          'signaling',
          sessionId,
          'viewerCandidates',
        ),
        event.candidate.toJSON(),
      ).catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      if (cancelled) return;
      const state = pc.connectionState;
      if (state === 'connected') setRtcStatus('connected');
      else if (state === 'disconnected') setRtcStatus('disconnected');
      else if (state === 'failed') setRtcStatus('failed');
      else if (state === 'connecting' || state === 'new') setRtcStatus('connecting');
    };

    const sigDocRef = doc(db, COLLECTIONS.LIVE_ROOMS, roomId, 'signaling', sessionId);
    setDoc(sigDocRef, {
      viewerName: userName,
      viewerDocId,
      status: 'waiting',
      createdAt: Date.now(),
    }).catch(() => {});

    const unsubSigDoc = onSnapshot(sigDocRef, async (docSnap) => {
      if (cancelled || !docSnap.exists()) return;
      const data = docSnap.data() as { offer?: RTCSessionDescriptionInit };
      if (data?.offer && !pc.currentRemoteDescription) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
          const queued = pendingHostIce.splice(0);
          for (const cand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await updateDoc(sigDocRef, {
            answer: { type: answer.type, sdp: answer.sdp },
            status: 'answered',
            updatedAt: Date.now(),
          });
        } catch {
          if (!cancelled) {
            setRtcStatus('failed');
          }
        }
      }
    });

    const unsubHostIce = onSnapshot(
      collection(
        db,
        COLLECTIONS.LIVE_ROOMS,
        roomId,
        'signaling',
        sessionId,
        'hostCandidates',
      ),
      (iceSnap) => {
        if (cancelled) return;
        iceSnap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const cand = change.doc.data() as RTCIceCandidateInit;
          if (pc.remoteDescription) {
            pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          } else {
            pendingHostIce.push(cand);
          }
        });
      },
    );

    return () => {
      cancelled = true;
      unsubSigDoc();
      unsubHostIce();
      try {
        pc.close();
      } catch {
        // ignore
      }
      remoteStreamRef.current = null;
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
      deleteDoc(sigDocRef).catch(() => {});
    };
  }, [enteredRoom?.id, isHost, viewerDocId, joinNonce, userName]);

  const toggleHostCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length === 0) {
      setErrorMsg('Esta transmisión se inició solo con audio.');
      return;
    }
    const next = !camEnabled;
    videoTracks.forEach((t) => {
      t.enabled = next;
    });
    setCamEnabled(next);
  };

  const toggleHostMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) return;
    const next = !micEnabled;
    audioTracks.forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
  };

  const handleToggleViewerSound = () => {
    const videoEl = remoteVideoRef.current;
    if (!videoEl) return;
    if (videoEl.muted || needsUnmute) {
      videoEl.muted = false;
      videoEl
        .play()
        .then(() => {
          setNeedsUnmute(false);
          setIsMutedViewer(false);
        })
        .catch(() => {});
    } else {
      videoEl.muted = true;
      setIsMutedViewer(true);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !enteredRoom) return;
    setErrorMsg(null);
    const check = moderateCommentText(inputText);
    if (!check.allowed) {
      setErrorMsg(check.reason);
      if (check.severity === 'zero_tolerance' && onAccountSuspended) {
        onAccountSuspended(check.violatedLaw, check.reason);
      }
      return;
    }
    const nowMs = Date.now();
    const msgId = `lmsg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const newMsg: LiveMessage = {
      id: msgId,
      roomId: enteredRoom.id,
      authorName: userName,
      authorBadge: isRoomHost(enteredRoom)
        ? 'Anfitrión/a'
        : userIsFounder
          ? 'Autor/a Fundador/a'
          : undefined,
      text: inputText.trim(),
      isQuestion,
      isHighlighted: false,
      createdAt: new Date(nowMs).toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      createdAtMs: nowMs,
    };
    setInputText('');

    const path = `${COLLECTIONS.LIVE_ROOMS}/${enteredRoom.id}/messages/${msgId}`;
    try {
      await setDoc(
        doc(db, COLLECTIONS.LIVE_ROOMS, enteredRoom.id, 'messages', msgId),
        stripUndefined(newMsg),
      );
    } catch (err) {
      setErrorMsg('No se pudo enviar el mensaje a la sala en vivo.');
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch {
        // Diagnostic logged
      }
    }
  };

  const toggleHighlightQuestion = async (msgId: string) => {
    if (!enteredRoom) return;
    const target = messages.find((m) => m.id === msgId);
    if (!target) return;
    if (!target.isHighlighted && highlightedQuestions.length >= 30) {
      setErrorMsg('Ya destacaste el máximo de 30 preguntas favoritas en esta sala.');
      return;
    }
    setErrorMsg(null);
    const nextHighlighted = !target.isHighlighted;
    const path = `${COLLECTIONS.LIVE_ROOMS}/${enteredRoom.id}/messages/${msgId}`;
    try {
      await updateDoc(doc(db, COLLECTIONS.LIVE_ROOMS, enteredRoom.id, 'messages', msgId), {
        isHighlighted: nextHighlighted,
      });
    } catch (err) {
      setErrorMsg('No se pudo actualizar la pregunta destacada.');
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch {
        // Diagnostic logged
      }
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs tracking-widest uppercase text-[#D4AF37] mb-1">
            Transmisiones en Tiempo Real · Club de Fans
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5EFE6]">
            Salas En Vivo
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setShowNewRoom(!showNewRoom)}
          className="flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C] min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          <span>Crear Sala En Vivo</span>
        </button>
      </div>

      {showNewRoom && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newTitle.trim()) return;
            const nowMs = Date.now();
            const created: LiveRoom = {
              id: `room_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
              title: newTitle.trim(),
              bookTitle: newBookTitle.trim() || undefined,
              hostName: userName,
              hostEmail: userEmail.trim().toLowerCase() || undefined,
              hostIsFounder: userIsFounder,
              mode: newMode,
              privacy: newPrivacy,
              status: 'En Vivo',
              viewersCount: 1,
              topic:
                newTopic.trim() ||
                (newBookTitle.trim()
                  ? `Presentación y charla en vivo sobre "${newBookTitle.trim()}".`
                  : 'Conversación abierta con lectores y lectoras en tiempo real.'),
              createdAtMs: nowMs,
            };
            onCreateRoom(created);
            setNewTitle('');
            setNewBookTitle('');
            setNewTopic('');
            setShowNewRoom(false);
            enterRoom(created.id);
          }}
          className="rounded-2xl border border-[#D4AF37]/40 bg-[#140F11] p-5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Título de tu transmisión..."
              className="rounded-lg border border-[#3B161E] bg-[#0B090A] px-3 py-2.5 text-xs text-[#F5EFE6] focus:border-[#D4AF37] focus:outline-none"
              required
            />
            <div>
              <input
                type="text"
                list="noctabooks-live-books"
                value={newBookTitle}
                onChange={(e) => setNewBookTitle(e.target.value)}
                placeholder="Libro que presentás (opcional)..."
                className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] px-3 py-2.5 text-xs text-[#F5EFE6] focus:border-[#D4AF37] focus:outline-none"
              />
              {novels.length > 0 && (
                <datalist id="noctabooks-live-books">
                  {novels.map((n) => (
                    <option key={n.id} value={n.title} />
                  ))}
                </datalist>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Tema de la charla (ej. Capítulos nuevos, Q&A, spoilers)..."
              className="sm:col-span-1 rounded-lg border border-[#3B161E] bg-[#0B090A] px-3 py-2.5 text-xs text-[#F5EFE6] focus:border-[#D4AF37] focus:outline-none"
            />
            <select
              value={`${newMode}|${newPrivacy}`}
              onChange={(e) => {
                const [m, p] = e.target.value.split('|');
                setNewMode(m as 'Video' | 'Audio');
                setNewPrivacy(p as 'Pública' | 'Club de Fans');
              }}
              className="rounded-lg border border-[#3B161E] bg-[#0B090A] px-3 py-2.5 text-xs text-[#F5EFE6]"
            >
              <option value="Video|Pública">Video · Pública</option>
              <option value="Audio|Pública">Audio · Pública</option>
              <option value="Video|Club de Fans">Video · Club de Fans</option>
              <option value="Audio|Club de Fans">Audio · Club de Fans</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-[#D4AF37] py-2.5 px-4 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C]"
            >
              Iniciar Sala En Vivo
            </button>
          </div>
        </form>
      )}

      {/* Active Live Rooms Grid */}
      {activeRooms.length === 0 ? (
        <div className="rounded-2xl border border-[#D4AF37]/35 bg-[#140F11] p-10 text-center space-y-3">
          <Radio className="w-8 h-8 text-[#D4AF37] mx-auto" />
          <p className="font-mono-tabular text-xs uppercase tracking-widest text-[#D4AF37]">
            0 salas activas
          </p>
          <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EFE6]">
            Inaugurá el primer Vivo literario de Noctabooks
          </h3>
          <p className="text-xs leading-relaxed text-[#C9BFAF] max-w-lg mx-auto">
            Aún no hay transmisiones activas. Cuando alguien inicie un vivo desde cualquier teléfono, aparecerá aquí al instante para toda la comunidad.
          </p>
          <div>
            <button
              type="button"
              onClick={() => setShowNewRoom(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C]"
            >
              <Plus className="w-4 h-4" />
              <span>Crear Sala En Vivo</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeRooms.map((room) => {
            const hostCard = isRoomHost(room);
            return (
              <div
                key={room.id}
                role="button"
                tabIndex={0}
                onClick={() => enterRoom(room.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    enterRoom(room.id);
                  }
                }}
                className="group cursor-pointer text-left rounded-2xl border border-[#3B161E] bg-[#140F11] hover:border-[#D4AF37] hover:bg-[#5C1624]/25 p-5 transition-all flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs mb-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#D4AF37]">
                      <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                      {room.mode === 'Video' ? (
                        <Video className="w-3.5 h-3.5" />
                      ) : (
                        <Mic className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {room.status} · {room.mode}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#C9BFAF]">
                      {room.privacy === 'Club de Fans' && (
                        <Lock className="w-3 h-3 text-[#D4AF37]" />
                      )}
                      {room.privacy}
                    </span>
                  </div>

                  <h3 className="font-display text-2xl font-semibold text-[#F5EFE6] group-hover:text-[#D4AF37] transition-colors">
                    {room.title}
                  </h3>

                  {room.bookTitle && (
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#D4AF37]">
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>Libro: {room.bookTitle}</span>
                    </p>
                  )}

                  <p className="mt-1.5 text-xs text-[#C9BFAF] line-clamp-2">{room.topic}</p>
                </div>

                <div className="pt-3 border-t border-[#3B161E]/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs text-[#C9BFAF]">
                    <span className="inline-flex items-center gap-1 font-medium text-[#F5EFE6]">
                      {room.hostName}
                      {room.hostIsFounder && <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />}
                    </span>
                    <span className="font-mono-tabular inline-flex items-center gap-1 text-[#C9BFAF]">
                      <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
                      {room.viewersCount}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      enterRoom(room.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C] shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{hostCard ? 'Entrar a mi sala' : 'Entrar al vivo'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Live Room (Host Broadcaster or Spectator Receiver via WebRTC) */}
      {enteredRoomId && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#0B090A] text-[#F5EFE6]"
          role="dialog"
          aria-modal="true"
          aria-label={enteredRoom ? `Sala en vivo: ${enteredRoom.title}` : 'Sala en vivo'}
        >
          {!enteredRoom ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-full border border-[#D4AF37]/40 bg-[#5C1624] flex items-center justify-center">
                <Radio className="w-6 h-6 text-[#D4AF37]" />
              </div>
              <h3 className="font-display text-3xl font-semibold text-[#F5EFE6]">
                Esta transmisión en vivo finalizó
              </h3>
              <p className="text-xs text-[#C9BFAF] max-w-md">
                El anfitrión o la anfitriona cerró la sala. Podés volver para unirte a otro vivo activo de la comunidad.
              </p>
              <button
                type="button"
                onClick={exitRoom}
                className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Volver a Salas En Vivo</span>
              </button>
            </div>
          ) : (
            <>
              {/* Fullscreen Top Header */}
              <header className="shrink-0 border-b border-[#3B161E] bg-[#140F11]/95 backdrop-blur-md px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={exitRoom}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B161E] bg-[#0B090A] px-3 py-2 text-xs font-medium text-[#C9BFAF] hover:border-[#D4AF37] hover:text-[#F5EFE6] shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4 text-[#D4AF37]" />
                    <span>Salir del vivo</span>
                  </button>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-red-950/70 border border-red-500/40 px-2 py-0.5 font-semibold text-red-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-400 animate-pulse" />
                        EN VIVO
                      </span>
                      <span className="text-[#D4AF37] font-medium">
                        {enteredRoom.mode} · {enteredRoom.privacy}
                      </span>
                    </div>
                    <h3 className="font-display text-lg sm:text-xl font-semibold text-[#F5EFE6] truncate mt-0.5">
                      {enteredRoom.title}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#0B090A] px-3 py-1.5 text-xs font-mono-tabular text-[#F5EFE6]">
                    <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>{liveViewerCount ?? enteredRoom.viewersCount}</span>
                    <span className="hidden sm:inline text-[#C9BFAF]">espectadores</span>
                  </div>

                  {canModerateRoom(enteredRoom) && onEndRoom && (
                    <button
                      type="button"
                      onClick={() => handleEndLiveRoom(enteredRoom)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/60"
                    >
                      <StopCircle className="w-4 h-4" />
                      <span>Finalizar vivo</span>
                    </button>
                  )}
                </div>
              </header>

              {/* Fullscreen Main Split Content */}
              <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
                {/* Stage, Host Info, Topic/Book & Highlighted Questions */}
                <div className="lg:col-span-7 lg:overflow-y-auto p-4 sm:p-6 space-y-4">
                  {/* Host & Presented Book/Topic Card */}
                  <div className="rounded-2xl border border-[#3B161E] bg-[#140F11] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full border border-[#D4AF37]/60 bg-[#5C1624] flex items-center justify-center font-display text-lg font-semibold text-[#D4AF37] shrink-0">
                          {enteredRoom.hostName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-[#F5EFE6]">
                              {enteredRoom.hostName}
                            </span>
                            {enteredRoom.hostIsFounder && (
                              <Crown
                                className="w-3.5 h-3.5 text-[#D4AF37]"
                                aria-label="Autor/a Fundador/a"
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-[#C9BFAF]">
                            {isHost
                              ? `Transmitiendo en vivo · ${connectedPeersCount} conexión(es) WebRTC activa(s)`
                              : rtcStatus === 'connected'
                                ? 'Anfitrión/a en vivo · Señal WebRTC conectada'
                                : 'Anfitrión/a en vivo · Modo espectador/a'}
                          </p>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B161E] bg-[#0B090A] px-3 py-1 text-[11px] text-[#D4AF37] font-medium">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isHost ? 'Anfitrión/a' : 'Modo Espectador/a'}</span>
                      </span>
                    </div>

                    <div className="rounded-xl border border-[#5C1624]/80 bg-[#0B090A] p-3.5 space-y-1.5">
                      {enteredRoom.bookTitle && (
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
                          <BookOpen className="w-4 h-4 shrink-0" />
                          <span>Libro presentado: {enteredRoom.bookTitle}</span>
                        </div>
                      )}
                      <p className="text-xs leading-relaxed text-[#C9BFAF]">
                        <span className="font-semibold text-[#F5EFE6]">Tema: </span>
                        {enteredRoom.topic}
                      </p>
                    </div>
                  </div>

                  {/* WebRTC Live Broadcast Stage */}
                  <div className="rounded-2xl border border-[#5C1624] bg-[#140F11] overflow-hidden">
                    <div className="aspect-video max-h-[380px] w-full bg-gradient-to-br from-[#2B0C13] via-[#120A0D] to-[#0B090A] relative flex items-center justify-center overflow-hidden">
                      {isHost ? (
                        <>
                          <video
                            ref={localVideoRef}
                            autoPlay
                            muted
                            playsInline
                            className={`w-full h-full object-cover ${
                              hasLocalVideo && camEnabled ? 'opacity-100' : 'opacity-0'
                            }`}
                          />

                          {(!hasLocalVideo || !camEnabled) && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-3">
                              <div className="w-16 h-16 rounded-full border-2 border-[#D4AF37]/70 bg-[#5C1624] flex items-center justify-center">
                                {camEnabled ? (
                                  <Mic className="w-7 h-7 text-[#D4AF37]" />
                                ) : (
                                  <VideoOff className="w-7 h-7 text-[#D4AF37]" />
                                )}
                              </div>
                              <div>
                                <p className="text-[11px] uppercase tracking-widest text-[#D4AF37] font-semibold">
                                  {!hasLocalVideo
                                    ? 'Transmitiendo audio en vivo'
                                    : 'Cámara pausada'}
                                </p>
                                <h4 className="font-display text-2xl text-[#F5EFE6] mt-1">
                                  {enteredRoom.title}
                                </h4>
                              </div>
                            </div>
                          )}

                          {/* Host Camera & Microphone Controls */}
                          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="rounded-lg bg-[#0B090A]/80 border border-[#3B161E] px-2.5 py-1 text-[11px] text-[#F5EFE6] inline-flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                              <span>Tu transmisión</span>
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={toggleHostCamera}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold border transition-colors ${
                                  camEnabled && hasLocalVideo
                                    ? 'bg-[#0B090A]/85 border-[#D4AF37]/50 text-[#F5EFE6] hover:border-[#D4AF37]'
                                    : 'bg-red-950/85 border-red-500/50 text-red-200'
                                }`}
                              >
                                {camEnabled && hasLocalVideo ? (
                                  <Video className="w-4 h-4 text-[#D4AF37]" />
                                ) : (
                                  <VideoOff className="w-4 h-4" />
                                )}
                                <span>{camEnabled ? 'Cámara activa' : 'Cámara apagada'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={toggleHostMic}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold border transition-colors ${
                                  micEnabled
                                    ? 'bg-[#0B090A]/85 border-[#D4AF37]/50 text-[#F5EFE6] hover:border-[#D4AF37]'
                                    : 'bg-red-950/85 border-red-500/50 text-red-200'
                                }`}
                              >
                                {micEnabled ? (
                                  <Mic className="w-4 h-4 text-[#D4AF37]" />
                                ) : (
                                  <MicOff className="w-4 h-4" />
                                )}
                                <span>{micEnabled ? 'Micrófono activo' : 'Micrófono silenciado'}</span>
                              </button>
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Always keep <video autoPlay playsInline /> mounted for remote WebRTC video+audio */}
                          <video
                            ref={remoteVideoRef}
                            autoPlay
                            playsInline
                            className={`w-full h-full object-cover ${
                              hasRemoteStream && remoteHasVideo ? 'opacity-100' : 'opacity-0'
                            }`}
                          />

                          {(!hasRemoteStream || !remoteHasVideo) && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-3">
                              <div className="w-16 h-16 rounded-full border-2 border-[#D4AF37]/70 bg-[#5C1624] flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.2)]">
                                {enteredRoom.mode === 'Video' ? (
                                  <Video className="w-7 h-7 text-[#D4AF37]" />
                                ) : (
                                  <Mic className="w-7 h-7 text-[#D4AF37]" />
                                )}
                              </div>
                              <div>
                                <p className="text-[11px] uppercase tracking-widest text-[#D4AF37] font-semibold">
                                  {hasRemoteStream
                                    ? 'Audio en vivo conectado'
                                    : rtcStatus === 'failed'
                                      ? 'Sin conexión directa con el anfitrión/a'
                                      : `Conectando transmisión de ${enteredRoom.hostName}...`}
                                </p>
                                <h4 className="font-display text-2xl sm:text-3xl text-[#F5EFE6] mt-1">
                                  {enteredRoom.title}
                                </h4>
                              </div>
                              <p className="text-xs text-[#C9BFAF] max-w-md">
                                {hasRemoteStream
                                  ? `Estás escuchando en vivo a ${enteredRoom.hostName}. Podés comentar o enviar preguntas en el chat.`
                                  : rtcStatus === 'failed'
                                    ? 'Verificá tu conexión o reintentá salir y volver a entrar a la sala.'
                                    : 'Estableciendo conexión WebRTC directa con el dispositivo del anfitrión/a...'}
                              </p>
                            </div>
                          )}

                          {/* Spectator Audio Unmute & Controls */}
                          {hasRemoteStream && (
                            <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
                              <span className="rounded-lg bg-[#0B090A]/80 border border-[#3B161E] px-2.5 py-1 text-[11px] text-[#F5EFE6] inline-flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                                <span>En directo</span>
                              </span>

                              {needsUnmute ? (
                                <button
                                  type="button"
                                  onClick={handleToggleViewerSound}
                                  className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0B090A] shadow-lg hover:bg-[#E0BE4C]"
                                >
                                  <Volume2 className="w-4 h-4" />
                                  <span>Activar sonido</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={handleToggleViewerSound}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B090A]/85 border border-[#D4AF37]/50 px-3 py-2 text-xs font-semibold text-[#F5EFE6] hover:border-[#D4AF37]"
                                >
                                  {isMutedViewer ? (
                                    <VolumeX className="w-4 h-4 text-red-300" />
                                  ) : (
                                    <Volume2 className="w-4 h-4 text-[#D4AF37]" />
                                  )}
                                  <span>{isMutedViewer ? 'Activar sonido' : 'Silenciar'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {/* Highlighted Questions (up to 30) */}
                    <div className="p-4 border-t border-[#3B161E] bg-[#0B090A]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                          Preguntas Destacadas en Pantalla
                        </span>
                        <span className="font-mono-tabular text-xs text-[#C9BFAF]">
                          {highlightedQuestions.length} / 30
                        </span>
                      </div>
                      {highlightedQuestions.length === 0 ? (
                        <p className="text-xs text-[#8D7D72]">
                          {canModerateRoom(enteredRoom)
                            ? 'Tocá la estrella en cualquier pregunta del chat para fijarla en pantalla.'
                            : `${enteredRoom.hostName} puede destacar preguntas del chat para responderlas en vivo.`}
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-40 overflow-y-auto">
                          {highlightedQuestions.map((q) => (
                            <div
                              key={q.id}
                              className="rounded-xl border border-[#D4AF37]/40 bg-[#5C1624]/30 px-3.5 py-2.5 flex items-start justify-between gap-2"
                            >
                              <div>
                                <span className="text-[11px] font-semibold text-[#D4AF37]">
                                  {q.authorName}
                                </span>
                                <p className="text-xs text-[#F5EFE6] mt-0.5">{q.text}</p>
                              </div>
                              {canModerateRoom(enteredRoom) && (
                                <button
                                  type="button"
                                  onClick={() => toggleHighlightQuestion(q.id)}
                                  className="text-[11px] text-[#C9BFAF] hover:text-[#D4AF37] shrink-0"
                                >
                                  Quitar
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200">
                      {errorMsg}
                    </div>
                  )}
                </div>

                {/* Real-time Firestore Chat Column */}
                <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[#3B161E] bg-[#140F11] flex flex-col min-h-[380px] lg:h-full">
                  <div className="px-4 py-3 border-b border-[#3B161E] flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                        Chat en Vivo
                      </span>
                      <span className="text-[10px] text-[#8D7D72]">· Tiempo real</span>
                    </div>
                    <span className="font-mono-tabular text-xs text-[#C9BFAF]">
                      {questionQueue.length} preguntas
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                    {roomMessages.length === 0 ? (
                      <p className="text-xs text-[#8D7D72] text-center py-10">
                        Todavía no hay mensajes en esta sala. ¡Saludá o dejá tu comentario!
                      </p>
                    ) : (
                      roomMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`rounded-xl border p-3 ${
                            msg.isQuestion
                              ? 'border-[#5C1624] bg-[#1B0C10]'
                              : 'border-[#251116] bg-[#0B090A]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-semibold text-[#D4AF37]">
                              {msg.authorName}
                              {msg.authorBadge && (
                                <span className="ml-1.5 text-[10px] text-[#C9BFAF]">
                                  · {msg.authorBadge}
                                </span>
                              )}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-[#8D7D72] font-mono-tabular">
                                {msg.createdAt}
                              </span>
                              {msg.isQuestion && canModerateRoom(enteredRoom) && (
                                <button
                                  type="button"
                                  onClick={() => toggleHighlightQuestion(msg.id)}
                                  title="Destacar pregunta (máx. 30)"
                                  className={`p-1 rounded ${
                                    msg.isHighlighted
                                      ? 'text-[#D4AF37]'
                                      : 'text-[#8D7D72] hover:text-[#D4AF37]'
                                  }`}
                                >
                                  <Star
                                    className={`w-3.5 h-3.5 ${
                                      msg.isHighlighted ? 'fill-[#D4AF37]' : ''
                                    }`}
                                  />
                                </button>
                              )}
                              {onReportComment && (
                                <button
                                  type="button"
                                  onClick={() => onReportComment(msg.id, msg.authorName, msg.text)}
                                  className="inline-flex items-center gap-1 rounded border border-[#3B161E] px-1.5 py-0.5 text-[10px] text-[#C9BFAF] hover:border-[#D4AF37] hover:text-[#D4AF37]"
                                  title="Denunciar comentario"
                                >
                                  <Flag className="w-2.5 h-2.5" />
                                  <span>Denunciar comentario</span>
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="text-xs text-[#F5EFE6] leading-relaxed">{msg.text}</p>
                        </div>
                      ))
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form
                    onSubmit={handleSendMessage}
                    className="p-3 border-t border-[#3B161E] bg-[#0B090A] space-y-2 shrink-0"
                  >
                    <p className="rounded-lg border border-[#3B161E] bg-[#140F11] px-2.5 py-1.5 text-[10px] leading-relaxed text-[#C9BFAF]">
                      {COMMENT_MODERATION_REMINDER}
                    </p>
                    <label className="flex items-center gap-2 text-xs text-[#C9BFAF] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isQuestion}
                        onChange={(e) => setIsQuestion(e.target.checked)}
                        className="accent-[#D4AF37]"
                      />
                      <MessageCircleQuestion className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Enviar a la cola de preguntas para {enteredRoom.hostName}</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={inputText}
                        onChange={(e) => {
                          setInputText(e.target.value);
                          if (errorMsg) setErrorMsg(null);
                        }}
                        placeholder="Comentá en el vivo..."
                        className="flex-1 rounded-lg border border-[#3B161E] bg-[#140F11] px-3 py-2.5 text-xs text-[#F5EFE6] focus:border-[#D4AF37] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C] inline-flex items-center gap-1.5"
                        aria-label="Enviar mensaje"
                      >
                        <Send className="w-4 h-4" />
                        <span className="hidden sm:inline">Enviar</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
