import {
  DEMO_VOLUNTEERS,
  addDemoChatMessage,
  listDemoChatMessages,
  subscribeToDemoChat,
  type DemoChatMessage,
} from '@safe-path/shared';
import { useEffect, useMemo, useState } from 'react';

export function ProfessionalChatPage({
  onBack,
  onQuickExit,
}: {
  onBack: () => void;
  onQuickExit: () => void;
}) {
  const activeVolunteers = useMemo(
    () => DEMO_VOLUNTEERS.filter((volunteer) => volunteer.active),
    [],
  );
  const [selectedId, setSelectedId] = useState(activeVolunteers[0]?.id ?? '');
  const [messages, setMessages] = useState<DemoChatMessage[]>(() =>
    activeVolunteers[0] ? listDemoChatMessages(activeVolunteers[0].id) : [],
  );
  const [draft, setDraft] = useState('');
  const [sentNotice, setSentNotice] = useState('');
  const selected = activeVolunteers.find((volunteer) => volunteer.id === selectedId);

  const refresh = () => setMessages(selectedId ? listDemoChatMessages(selectedId) : []);
  useEffect(() => {
    refresh();
    return subscribeToDemoChat(refresh);
  }, [selectedId]);

  const sendMessage = () => {
    const text = draft.trim();
    if (!text || !selectedId) return;
    addDemoChatMessage({ volunteerId: selectedId, sender: 'user', text });
    setDraft('');
    setSentNotice('Message sent to the volunteer dashboard.');
    window.setTimeout(() => setSentNotice(''), 2400);
  };

  return (
    <section className="sp-professional-page" aria-label="Talk to real professionals">
      <div className="sp-professional-header">
        <div>
          <p className="sp-eyebrow">REAL HUMAN SUPPORT · DEMO</p>
          <h1>Talk to a real professional</h1>
          <p className="sp-professional-subtitle">
            Choose an active volunteer and send a private demo message. A volunteer sees the exact
            text in their chat dashboard.
          </p>
        </div>
        <div className="sp-professional-actions">
          <button type="button" className="sp-outline-pill" onClick={onBack}>
            Back to Help Chat
          </button>
          <button type="button" className="sp-quick-exit" onClick={onQuickExit}>
            Quick Exit
          </button>
        </div>
      </div>

      <div className="sp-professional-layout">
        <aside className="sp-volunteer-list" aria-label="Active volunteers">
          <div className="sp-professional-card-heading">
            <span className="sp-eyebrow">AVAILABLE NOW</span>
            <strong>
              {activeVolunteers.length} active volunteer{activeVolunteers.length === 1 ? '' : 's'}
            </strong>
          </div>
          {activeVolunteers.map((volunteer) => (
            <button
              key={volunteer.id}
              type="button"
              className={`sp-volunteer-option${selectedId === volunteer.id ? ' selected' : ''}`}
              onClick={() => setSelectedId(volunteer.id)}
            >
              <span className="sp-volunteer-avatar">{volunteer.name.slice(0, 1)}</span>
              <span>
                <strong>{volunteer.name}</strong>
                <small>{volunteer.specialty}</small>
                <small>{volunteer.languages.join(' · ')}</small>
              </span>
              <span className="sp-online-dot" aria-label="Active now" />
            </button>
          ))}
          <p className="sp-professional-note">
            Demo only · no emergency response or automatic contact.
          </p>
        </aside>

        <div className="sp-professional-chat-card">
          {selected ? (
            <>
              <header className="sp-chat-person-header">
                <span className="sp-volunteer-avatar large">{selected.name.slice(0, 1)}</span>
                <div>
                  <h2>Chat with {selected.name}</h2>
                  <p>
                    <span className="sp-online-dot" /> Active now · {selected.specialty}
                  </p>
                </div>
              </header>
              <div className="sp-professional-messages" aria-live="polite">
                {messages.length === 0 ? (
                  <div className="sp-empty-chat">
                    <strong>Start with a short message</strong>
                    <span>You can write what you need help with and choose what to share.</span>
                  </div>
                ) : (
                  messages.map((message) => (
                    <div key={message.id} className={`sp-professional-message ${message.sender}`}>
                      <span>{message.sender === 'user' ? 'You' : selected.name}</span>
                      <p>{message.text}</p>
                      <small>
                        {new Date(message.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </small>
                    </div>
                  ))
                )}
              </div>
              <div className="sp-professional-compose">
                <textarea
                  aria-label="Message volunteer"
                  rows={3}
                  placeholder="Write a message…"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      sendMessage();
                    }
                  }}
                />
                <div className="sp-compose-footer">
                  <span>Shift + Enter for a new line</span>
                  <button
                    type="button"
                    className="sp-chat-send"
                    disabled={!draft.trim()}
                    onClick={sendMessage}
                  >
                    Send message
                  </button>
                </div>
                {sentNotice && (
                  <p className="sp-send-notice" role="status">
                    {sentNotice}
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="hint">No volunteer is active right now.</p>
          )}
        </div>
      </div>
    </section>
  );
}
