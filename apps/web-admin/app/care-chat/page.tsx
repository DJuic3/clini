'use client';

import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getStoredUser } from '@/lib/api';
import {
  fetchCareMediaBlob,
  listAdminCareConversations,
  listAdminCareMessages,
  sendAdminCareMedia,
  sendAdminCareMessage,
  type CareConversationAdmin,
  type CareConversationDetail,
  type CareMessageAdmin,
} from '@/lib/care-chat';

function formatWhen(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 16);
  return date.toLocaleString();
}

function CareMediaPreview({ message }: { message: CareMessageAdmin }) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!message.hasMedia) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    (async () => {
      try {
        const blob = await fetchCareMediaBlob(message.id);
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load media');
        }
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [message.id, message.hasMedia]);

  if (error) return <span style={{ opacity: 0.85 }}>{error}</span>;
  if (!src) return <span style={{ opacity: 0.85 }}>Loading…</span>;

  if (message.messageType === 'voice') {
    return (
      <audio
        controls
        preload="metadata"
        src={src}
        style={{ width: '100%', maxWidth: 280 }}
      />
    );
  }
  if (message.messageType === 'image') {
    return (
      <a href={src} target="_blank" rel="noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={message.mediaName || 'Photo'}
          style={{
            display: 'block',
            maxWidth: '100%',
            maxHeight: 260,
            borderRadius: 10,
          }}
        />
      </a>
    );
  }
  return (
    <a
      href={src}
      download={message.mediaName || 'attachment'}
      style={{ color: 'inherit', fontWeight: 700 }}
    >
      📎 {message.mediaName || message.body || 'Download attachment'}
    </a>
  );
}

export default function CareChatAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="card" style={{ padding: 18 }}>
          <p className="muted">Loading care chats…</p>
        </div>
      }
    >
      <CareChatAdminPageInner />
    </Suspense>
  );
}

function CareChatAdminPageInner() {
  const user = getStoredUser();
  const canManage = Boolean(user?.permissions.includes('user:manage'));
  const searchParams = useSearchParams();
  const router = useRouter();
  const deepLinkId = Number(searchParams.get('c') || '');

  const [conversations, setConversations] = useState<CareConversationAdmin[]>(
    [],
  );
  const [selectedId, setSelectedId] = useState<number | null>(
    Number.isFinite(deepLinkId) && deepLinkId > 0 ? deepLinkId : null,
  );
  const [detail, setDetail] = useState<CareConversationDetail | null>(null);
  const [messages, setMessages] = useState<CareMessageAdmin[]>([]);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [sendError, setSendError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartedAtRef = useRef<number>(0);
  const selectedIdRef = useRef<number | null>(selectedId);
  const queryRef = useRef(query);

  const selected = useMemo(
    () => conversations.find((row) => row.id === selectedId) || null,
    [conversations, selectedId],
  );

  async function loadList(search = queryRef.current, silent = false) {
    if (!silent) setLoadingList(true);
    try {
      setConversations(await listAdminCareConversations(search));
      setLastSyncedAt(new Date());
      setError('');
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Failed to load chats');
      }
    } finally {
      if (!silent) setLoadingList(false);
    }
  }

  async function loadThread(conversationId: number, silent = false) {
    if (!silent) {
      setLoadingThread(true);
      setSendError('');
    }
    try {
      const data = await listAdminCareMessages(conversationId);
      setDetail(data.conversation);
      setMessages(data.messages);
      setError('');
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Failed to load messages');
      }
    } finally {
      if (!silent) setLoadingThread(false);
    }
  }

  function selectConversation(id: number) {
    setSelectedId(id);
    router.replace(`/care-chat?c=${id}`);
  }

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  useEffect(() => {
    if (!canManage) return;
    loadList();
  }, [canManage]);

  useEffect(() => {
    if (
      Number.isFinite(deepLinkId) &&
      deepLinkId > 0 &&
      deepLinkId !== selectedId
    ) {
      setSelectedId(deepLinkId);
    }
  }, [deepLinkId]);

  useEffect(() => {
    if (selectedId == null) {
      setDetail(null);
      setMessages([]);
      return;
    }
    loadThread(selectedId);
  }, [selectedId]);

  // Live refresh so admins see chats as they happen.
  useEffect(() => {
    if (!canManage) return;
    const timer = window.setInterval(() => {
      void loadList(queryRef.current, true);
      const openId = selectedIdRef.current;
      if (openId != null) void loadThread(openId, true);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [canManage]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, selectedId]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      mediaRecorderRef.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function onSend(event: FormEvent) {
    event.preventDefault();
    if (!selectedId || sending) return;
    if (!draft.trim() && !pendingFile) return;
    setSending(true);
    setSendError('');
    try {
      if (pendingFile) {
        await sendAdminCareMedia(selectedId, pendingFile, {
          fileName: pendingFile.name,
          caption: draft.trim() || undefined,
        });
        setPendingFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
      } else {
        await sendAdminCareMessage(selectedId, draft.trim());
      }
      setDraft('');
      await loadThread(selectedId);
      await loadList();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send reply');
    } finally {
      setSending(false);
    }
  }

  async function startRecording() {
    if (!selectedId || recording || sending) return;
    setSendError('');

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setSendError(
        'Voice notes need a secure page (HTTPS or localhost). Browsers block the microphone on plain http:// server addresses. Open the admin site over HTTPS, then try again.',
      );
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setSendError('This browser does not support microphone recording.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordChunksRef.current.push(event.data);
      };
      mediaRecorderRef.current = recorder;
      recordStartedAtRef.current = Date.now();
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds(
          Math.floor((Date.now() - recordStartedAtRef.current) / 1000),
        );
      }, 250);
      recorder.start();
      setRecording(true);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setSendError(
          'Microphone access was blocked. Click the lock/info icon in the browser address bar, allow Microphone, then try again.',
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setSendError('No microphone was found on this device.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setSendError(
          'The microphone is busy or unavailable. Close other apps using it and try again.',
        );
      } else {
        setSendError(
          'Could not start voice recording. If you are on a remote server, use HTTPS — browsers require it for microphone access.',
        );
      }
    }
  }

  function cancelRecording() {
    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((track) => track.stop());
      };
      recorder.stop();
    }
    mediaRecorderRef.current = null;
    recordChunksRef.current = [];
    setRecording(false);
    setRecordSeconds(0);
  }

  async function stopAndSendRecording() {
    if (!selectedId || !recording) return;
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    setSending(true);
    setSendError('');
    const durationMs = Date.now() - recordStartedAtRef.current;
    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);

    await new Promise<void>((resolve) => {
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((track) => track.stop());
        resolve();
      };
      recorder.stop();
    });

    try {
      const blob = new Blob(recordChunksRef.current, {
        type: recorder.mimeType || 'audio/webm',
      });
      if (durationMs < 700 || blob.size < 200) {
        throw new Error('Voice note was too short. Please try again.');
      }
      const ext = (recorder.mimeType || '').includes('mp4') ? 'm4a' : 'webm';
      await sendAdminCareMedia(selectedId, blob, {
        fileName: `clinic-voice.${ext}`,
        durationMs,
        fieldName: 'file',
      });
      setDraft('');
      await loadThread(selectedId);
      await loadList();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send voice note');
    } finally {
      mediaRecorderRef.current = null;
      recordChunksRef.current = [];
      setRecording(false);
      setRecordSeconds(0);
      setSending(false);
    }
  }

  if (!canManage) {
    return (
      <div className="card" style={{ padding: 18 }}>
        <h2 style={{ marginTop: 0 }}>Care chat</h2>
        <p className="muted">
          You need user-management rights to view caregiver–mother conversations.
        </p>
      </div>
    );
  }

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="card" style={{ padding: 18 }}>
        <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>Care chat</h2>
        <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
          Live caregiver–mother conversations across the system. Reply as clinic
          staff — your messages appear under your admin name for both participants.
        </p>
        <div className="metrics-row" style={{ marginTop: 14 }}>
          <span>
            <strong>{loadingList ? '—' : conversations.length}</strong>{' '}
            conversations
          </span>
          <span className="muted" style={{ fontSize: '0.8125rem' }}>
            {lastSyncedAt
              ? `Updated ${lastSyncedAt.toLocaleTimeString()}`
              : 'Waiting for sync…'}
          </span>
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <div
        className="card"
        style={{
          padding: 0,
          overflow: 'hidden',
          minHeight: 560,
          display: 'grid',
          gridTemplateColumns: 'minmax(260px, 340px) 1fr',
        }}
      >
        <div
          style={{
            borderRight: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            minHeight: 560,
          }}
        >
          <div style={{ padding: 12, borderBottom: '1px solid var(--border)' }}>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                loadList();
              }}
              style={{ display: 'flex', gap: 8 }}
            >
              <input
                className="input"
                style={{ fontSize: '0.875rem', padding: '8px 10px' }}
                placeholder="Search mother or caregiver…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button
                className="btn secondary"
                type="submit"
                style={{ fontSize: '0.8125rem', padding: '8px 12px' }}
              >
                Search
              </button>
            </form>
          </div>
          <div style={{ overflow: 'auto', flex: 1 }}>
            {loadingList ? (
              <p className="muted" style={{ padding: 16 }}>
                Loading…
              </p>
            ) : null}
            {!loadingList && conversations.length === 0 ? (
              <p className="muted" style={{ padding: 16 }}>
                No care conversations yet.
              </p>
            ) : null}
            {conversations.map((row) => {
              const active = row.id === selectedId;
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => selectConversation(row.id)}
                  style={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    border: 'none',
                    borderBottom: '1px solid var(--border)',
                    background: active ? '#e8f2ef' : 'transparent',
                    padding: '12px 14px',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--ink)' }}>
                    {row.motherName}
                  </div>
                  <div className="muted" style={{ fontSize: '0.8125rem' }}>
                    with {row.caregiverName}
                  </div>
                  <div
                    className="muted"
                    style={{
                      fontSize: '0.78rem',
                      marginTop: 6,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {row.lastBody || 'No messages yet'}
                  </div>
                  <div
                    className="muted"
                    style={{ fontSize: '0.75rem', marginTop: 6 }}
                  >
                    {formatWhen(row.lastMessageAt)} · {row.messageCount} msgs
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            minHeight: 560,
            background: '#f7fbf9',
          }}
        >
          {!selected ? (
            <div
              style={{
                flex: 1,
                display: 'grid',
                placeItems: 'center',
                padding: 24,
              }}
            >
              <p className="muted" style={{ margin: 0 }}>
                Select a conversation to read messages and reply as clinic staff.
              </p>
            </div>
          ) : (
            <>
              <div
                style={{
                  padding: '14px 16px',
                  borderBottom: '1px solid var(--border)',
                  background: '#fff',
                }}
              >
                <strong>
                  {detail?.motherName || selected.motherName} ↔{' '}
                  {detail?.caregiverName || selected.caregiverName}
                </strong>
                <div className="muted" style={{ fontSize: '0.8125rem' }}>
                  {selected.facilityName || 'No facility'} · Mother:{' '}
                  {selected.motherPhone || selected.motherEmail || '—'} ·
                  Caregiver:{' '}
                  {selected.caregiverPhone || selected.caregiverEmail || '—'}
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  overflow: 'auto',
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                {loadingThread ? (
                  <p className="muted">Loading messages…</p>
                ) : null}
                {!loadingThread && messages.length === 0 ? (
                  <p className="muted">No messages in this conversation yet.</p>
                ) : null}
                {messages.map((message) => {
                  const fromMother =
                    detail != null &&
                    message.senderUserId === detail.motherUserId;
                  const fromCaregiver =
                    detail != null &&
                    message.senderUserId === detail.caregiverUserId;
                  const fromClinic = !fromMother && !fromCaregiver;
                  const align = fromMother
                    ? 'flex-end'
                    : fromClinic
                      ? 'center'
                      : 'flex-start';
                  const background = fromMother
                    ? '#0f766e'
                    : fromClinic
                      ? '#1e3a5f'
                      : '#fff';
                  const color =
                    fromMother || fromClinic ? '#fff' : 'var(--ink)';
                  return (
                    <div
                      key={message.id}
                      style={{
                        alignSelf: align,
                        maxWidth: fromClinic ? '88%' : '78%',
                      }}
                    >
                      <div
                        style={{
                          background,
                          color,
                          border:
                            fromMother || fromClinic
                              ? 'none'
                              : '1px solid var(--border)',
                          borderRadius: 14,
                          padding: '10px 12px',
                          boxShadow: '0 4px 14px rgba(20,53,43,0.06)',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '0.75rem',
                            opacity: 0.85,
                            marginBottom: 4,
                            fontWeight: 700,
                          }}
                        >
                          {fromClinic
                            ? `Clinic · ${message.senderName}`
                            : message.senderName}
                          {message.onBehalfOfMother
                            ? ` · sent by clinic (${message.sentByName || 'staff'})`
                            : ''}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.4 }}>
                          {message.hasMedia &&
                          (message.messageType === 'voice' ||
                            message.messageType === 'image' ||
                            message.messageType === 'file') ? (
                            <CareMediaPreview message={message} />
                          ) : (
                            message.body
                          )}
                        </div>
                      </div>
                      <div
                        className="muted"
                        style={{
                          fontSize: '0.72rem',
                          marginTop: 4,
                          textAlign: fromMother
                            ? 'right'
                            : fromClinic
                              ? 'center'
                              : 'left',
                        }}
                      >
                        {formatWhen(message.createdAt)}
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={onSend}
                style={{
                  borderTop: '1px solid var(--border)',
                  background: '#fff',
                  padding: 14,
                }}
              >
                <p className="muted" style={{ margin: '0 0 8px', fontSize: '0.8rem' }}>
                  Replies are sent as{' '}
                  <strong style={{ color: 'var(--ink)' }}>
                    {user?.fullName || 'clinic staff'}
                  </strong>
                  . You can send text, voice notes, photos, or files.
                </p>
                {pendingFile ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 8,
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: '#f5faf8',
                      border: '1px solid var(--border)',
                      fontSize: '0.85rem',
                    }}
                  >
                    <span style={{ flex: 1 }}>
                      Attachment: <strong>{pendingFile.name}</strong>
                    </span>
                    <button
                      type="button"
                      className="btn secondary"
                      style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                      onClick={() => {
                        setPendingFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ) : null}
                {sendError ? <p className="error">{sendError}</p> : null}
                {recording ? (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span style={{ color: '#b42318', fontWeight: 700, flex: 1 }}>
                      Recording… {Math.floor(recordSeconds / 60)}:
                      {String(recordSeconds % 60).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={sending}
                      onClick={cancelRecording}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={sending}
                      onClick={stopAndSendRecording}
                    >
                      {sending ? 'Sending…' : 'Send voice'}
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                    <textarea
                      className="input"
                      rows={3}
                      style={{ flex: 1, resize: 'vertical' }}
                      placeholder={
                        pendingFile
                          ? 'Optional caption for the attachment…'
                          : 'Type a clinic reply…'
                      }
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      disabled={sending}
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,audio/*,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx,.zip"
                      style={{ display: 'none' }}
                      onChange={(event) => {
                        const file = event.target.files?.[0] || null;
                        setPendingFile(file);
                      }}
                    />
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={sending}
                      title="Attach file"
                      onClick={() => fileInputRef.current?.click()}
                      style={{ fontSize: '0.875rem' }}
                    >
                      Attach
                    </button>
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={sending}
                      title="Record voice note"
                      onClick={startRecording}
                      style={{ fontSize: '0.875rem' }}
                    >
                      Voice
                    </button>
                    <button
                      className="btn"
                      type="submit"
                      disabled={
                        sending || (!draft.trim() && !pendingFile)
                      }
                      style={{ fontSize: '0.875rem' }}
                    >
                      {sending ? 'Sending…' : 'Send as clinic'}
                    </button>
                  </div>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
