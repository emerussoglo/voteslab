'use client';

import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import { Icon } from './Icons';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
} 

const suggestions = [
  'Organiser un événement',
  'Acheter un billet',
  'Faire un don',
];

const AssistantIcon: React.FC<{ size?: number }> = ({ size = 25 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 8.5a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-8l-5 4v-4.6a3 3 0 0 1-2-2.8v-7.6Z" />
    <circle cx="10" cy="12.5" r="1" fill="currentColor" stroke="none" />
    <circle cx="14" cy="12.5" r="1" fill="currentColor" stroke="none" />
    <circle cx="18" cy="12.5" r="1" fill="currentColor" stroke="none" />
    <path d="m25.3 2.8.9 2.5 2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9.9-2.5Z" fill="currentColor" stroke="none" />
  </svg>
);

export const ChatAssistant: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Bonjour ! Comment pouvons-nous vous aider sur VotesLab ?',
    },
  ]);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    inputRef.current?.focus();
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, typing]);

  const sendMessage = async (value = input) => {
    const text = value.trim();
    if (!text || typing) return;

    setError('');
    setInput('');
    setMessages((current) => [...current, {
      id: `${Date.now()}-user`,
      role: 'user',
      text,
    }]);
    setTyping(true);
    try {
      const response = await apiFetch<{ reply: string }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text }),
      });
      await new Promise<void>((resolve) => window.setTimeout(resolve, 350));
      setMessages((current) => [...current, {
        id: `${Date.now()}-assistant`,
        role: 'assistant',
        text: response.reply,
      }]);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Le chat est momentanément indisponible.');
    } finally {
      setTyping(false);
    }
  };

  return (
    <>
      {open && (
        <section
          className="vl-chat-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="vl-chat-title"
        >
          <header className="vl-chat-header">
            <div>
              <span className="vl-chat-brand-icon"><AssistantIcon size={24} /></span>
            </div>
            <div className="vl-chat-header-copy">
              <span className="vl-chat-kicker">Assistance VotesLab</span>
              <h2 id="vl-chat-title">Comment vous aider ?</h2>
            </div>
            <button type="button" className="vl-chat-close" onClick={() => setOpen(false)} aria-label="Fermer le chat">
              <Icon name="close" size={18} />
            </button>
          </header>

          <div className="vl-chat-messages" aria-live="polite">
            {messages.map((message) => (
              <p key={message.id} className={`vl-chat-bubble is-${message.role}`}>
                {message.text}
              </p>
            ))}
            {typing && <p className="vl-chat-typing" role="status">VotesLab est en train d’écrire…</p>}
            <div ref={messagesEndRef} />
          </div>

          <div className="vl-chat-suggestions" aria-label="Suggestions rapides">
            {suggestions.map((suggestion) => (
              <button
                type="button"
                key={suggestion}
                disabled={typing}
                onClick={() => void sendMessage(suggestion)}
              >
                {suggestion}
              </button>
            ))}
          </div>

          {error && <p className="vl-chat-error" role="alert">{error}</p>}
          <form
            className="vl-chat-form"
            onSubmit={(event) => {
              event.preventDefault();
              void sendMessage();
            }}
          >
            <input
              ref={inputRef}
              type="text"
              maxLength={1200}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Écrivez votre message…"
              aria-label="Votre message"
              autoComplete="off"
            />
            <button type="submit" disabled={typing || !input.trim()} aria-label="Envoyer le message">
              <Icon name="arrowRight" size={18} />
            </button>
          </form>
        </section>
      )}
      <button
        type="button"
        className="vl-chat-launcher"
        onClick={() => setOpen((current) => !current)}
        aria-label={open ? 'Fermer le chat' : 'Ouvrir le chat VotesLab'}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        {open ? <Icon name="close" size={21} /> : <AssistantIcon size={27} />}
      </button>
    </>
  );
};
