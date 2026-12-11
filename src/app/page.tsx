'use client';

import { useChat, type UIMessage } from '@ai-sdk/react';
import { DefaultChatTransport, isToolUIPart } from 'ai';
import { useState, useEffect, useRef, useMemo, memo, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import TextareaAutosize from 'react-textarea-autosize';
import { Send } from 'lucide-react';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller';

const PROVIDERS = [
  { id: 'deepseek', name: 'DeepSeek', defaultModel: 'deepseek-v4-flash' },
  { id: 'openai', name: 'OpenAI', defaultModel: 'gpt-5-mini' },
  { id: 'anthropic', name: 'Anthropic', defaultModel: 'claude-sonnet-4-6' },
  { id: 'google', name: 'Google Gemini', defaultModel: 'gemini-3-flash' },
  { id: 'openrouter', name: 'OpenRouter', defaultModel: 'openai/gpt-5-mini' },
];

const MODELS: Record<string, { id: string; name: string }[]> = {
  deepseek: [
    { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro' },
    { id: 'deepseek-v4-flash', name: 'DeepSeek V4 Flash' },
    { id: 'deepseek-chat', name: 'DeepSeek V3 (Chat)' },
    { id: 'deepseek-reasoner', name: 'DeepSeek R1 (Reasoner)' },
  ],
  openai: [
    { id: 'gpt-5.5-pro', name: 'GPT-5.5 Pro' },
    { id: 'gpt-5.5', name: 'GPT-5.5' },
    { id: 'gpt-5', name: 'GPT-5' },
    { id: 'gpt-5-mini', name: 'GPT-5 mini' },
    { id: 'gpt-5-nano', name: 'GPT-5 nano' },
  ],
  anthropic: [
    { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6' },
    { id: 'claude-sonnet-4-5', name: 'Claude Sonnet 4.5' },
    { id: 'claude-opus-4-8', name: 'Claude Opus 4.8' },
    { id: 'claude-opus-4-7', name: 'Claude Opus 4.7' },
    { id: 'claude-opus-4-6', name: 'Claude Opus 4.6' },
    { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5' },
  ],
  google: [
    { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash' },
    { id: 'gemini-3-flash', name: 'Gemini 3 Flash' },
    { id: 'gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro Preview' },
    { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro' },
  ],
  // OpenRouter model ids are vendor-prefixed slugs routed through one API key.
  openrouter: [
    { id: 'openai/gpt-5-mini', name: 'OpenAI GPT-5 mini' },
    { id: 'openai/gpt-5', name: 'OpenAI GPT-5' },
    { id: 'openai/gpt-5-nano', name: 'OpenAI GPT-5 nano' },
    { id: 'anthropic/claude-sonnet-4.5', name: 'Anthropic Claude Sonnet 4.5' },
    { id: 'anthropic/claude-opus-4.1', name: 'Anthropic Claude Opus 4.1' },
    { id: 'google/gemini-2.5-flash', name: 'Google Gemini 2.5 Flash' },
    { id: 'google/gemini-2.5-pro', name: 'Google Gemini 2.5 Pro' },
    { id: 'x-ai/grok-4', name: 'xAI Grok 4' },
    { id: 'deepseek/deepseek-chat-v3-0324', name: 'DeepSeek V3 (0324)' },
    { id: 'deepseek/deepseek-r1', name: 'DeepSeek R1' },
    { id: 'meta-llama/llama-4-maverick', name: 'Meta Llama 4 Maverick' },
  ]
};

// Interfaces
interface ChatSession {
  id: string;
  title: string;
  messages: UIMessage[];
  createdAt: number;
}

const STARTER_PROMPTS = [
  {
    icon: (
      <svg className="w-5 h-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
    ),
    label: "Explore repositories",
    desc: "Search and explore repository contents",
    prompt: "Show me the repositories in my GitHub account and summarize their main topics."
  },
  {
    icon: (
      <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
    ),
    label: "Check active issues",
    desc: "List open bugs and feature requests",
    prompt: "List the open issues across my GitHub projects and suggest which ones to prioritize."
  },
  {
    icon: (
      <svg className="w-5 h-5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
      </svg>
    ),
    label: "Inspect recent commits",
    desc: "Look at files and commit messages",
    prompt: "List the last 5 commits in my primary active repository with author and date info."
  },
  {
    icon: (
      <svg className="w-5 h-5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
      </svg>
    ),
    label: "Trending TypeScript repos",
    desc: "Top repos in the last 24 hours",
    prompt: "Search GitHub for the top trending TypeScript repositories created or updated in the last 24 hours. List them with their name, description, star count, and a brief summary of what they do."
  }
];

export default function Page() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState(true); // Default open on desktop
  const [mounted, setMounted] = useState(false);
  const [input, setInput] = useState('');
  const [configError, setConfigError] = useState<string>('');
  const [settingsTab, setSettingsTab] = useState<'github' | 'ai'>('github');
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});

  const toggleKeyVisibility = (keyName: string) => {
    setShowKeys(prev => ({ ...prev, [keyName]: !prev[keyName] }));
  };
  
  // PAT Token State
  const [patToken, setPatToken] = useState<string>('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [tempToken, setTempToken] = useState('');

  // AI Model Provider State
  const [selectedProvider, setSelectedProvider] = useState<string>('deepseek');
  const [selectedModel, setSelectedModel] = useState<string>('deepseek-v4-flash');
  const [openaiKey, setOpenaiKey] = useState<string>('');
  const [anthropicKey, setAnthropicKey] = useState<string>('');
  const [geminiKey, setGeminiKey] = useState<string>('');
  const [deepseekKey, setDeepseekKey] = useState<string>('');
  const [openrouterKey, setOpenrouterKey] = useState<string>('');

  // Settings Temporary State (for Modal and Welcome Screen editing)
  const [tempProvider, setTempProvider] = useState<string>('deepseek');
  const [tempModel, setTempModel] = useState<string>('deepseek-v4-flash');
  const [tempOpenaiKey, setTempOpenaiKey] = useState<string>('');
  const [tempAnthropicKey, setTempAnthropicKey] = useState<string>('');
  const [tempGeminiKey, setTempGeminiKey] = useState<string>('');
  const [tempDeepseekKey, setTempDeepseekKey] = useState<string>('');
  const [tempOpenrouterKey, setTempOpenrouterKey] = useState<string>('');

  const handleTempProviderChange = (providerId: string) => {
    setTempProvider(providerId);
    const defaultModel = PROVIDERS.find(p => p.id === providerId)?.defaultModel || '';
    setTempModel(defaultModel);
  };

  const configRef = useRef({
    patToken,
    selectedProvider,
    selectedModel,
    openaiKey,
    anthropicKey,
    geminiKey,
    deepseekKey,
    openrouterKey
  });

  useEffect(() => {
    configRef.current = {
      patToken,
      selectedProvider,
      selectedModel,
      openaiKey,
      anthropicKey,
      geminiKey,
      deepseekKey,
      openrouterKey
    };
  }, [patToken, selectedProvider, selectedModel, openaiKey, anthropicKey, geminiKey, deepseekKey, openrouterKey]);

  const transport = useMemo(() => new DefaultChatTransport({
    api: '/api/chat',
    headers: () => {
      const cfg = configRef.current;
      let apiKey = '';
      if (cfg.selectedProvider === 'openai') apiKey = cfg.openaiKey;
      else if (cfg.selectedProvider === 'anthropic') apiKey = cfg.anthropicKey;
      else if (cfg.selectedProvider === 'google') apiKey = cfg.geminiKey;
      else if (cfg.selectedProvider === 'deepseek') apiKey = cfg.deepseekKey;
      else if (cfg.selectedProvider === 'openrouter') apiKey = cfg.openrouterKey;

      return {
        'x-github-token': cfg.patToken,
        'x-ai-provider': cfg.selectedProvider,
        'x-ai-model': cfg.selectedModel,
        'x-ai-api-key': apiKey
      };
    }
  }), []);

  const { messages, sendMessage, status, setMessages } = useChat({
    transport,
    experimental_throttle: 200, // Throttle updates to reduce re-renders during heavy tool-input streaming (e.g. create_or_update_file)
  });

  const lastMessageIsAssistant = messages.length > 0 && messages[messages.length - 1].role === 'assistant';

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastSavedStrRef = useRef<string>('[]');

  // Initialize and load sessions from localStorage on client-side mount
  useEffect(() => {
    setMounted(true);
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
    
    // Load PAT
    const storedPat = localStorage.getItem('github-agent:pat');
    if (storedPat) {
      setPatToken(storedPat);
      setTempToken(storedPat);
    }

    // Load AI Provider & Model
    const storedProvider = localStorage.getItem('github-agent:provider') || 'deepseek';
    setSelectedProvider(storedProvider);
    setTempProvider(storedProvider);

    const storedModel = localStorage.getItem('github-agent:model') || 'deepseek-v4-flash';
    setSelectedModel(storedModel);
    setTempModel(storedModel);

    // Load API Keys
    const storedOpenaiKey = localStorage.getItem('github-agent:key:openai') || '';
    setOpenaiKey(storedOpenaiKey);
    setTempOpenaiKey(storedOpenaiKey);

    const storedAnthropicKey = localStorage.getItem('github-agent:key:anthropic') || '';
    setAnthropicKey(storedAnthropicKey);
    setTempAnthropicKey(storedAnthropicKey);

    const storedGeminiKey = localStorage.getItem('github-agent:key:gemini') || '';
    setGeminiKey(storedGeminiKey);
    setTempGeminiKey(storedGeminiKey);

    const storedDeepseekKey = localStorage.getItem('github-agent:key:deepseek') || '';
    setDeepseekKey(storedDeepseekKey);
    setTempDeepseekKey(storedDeepseekKey);

    const storedOpenrouterKey = localStorage.getItem('github-agent:key:openrouter') || '';
    setOpenrouterKey(storedOpenrouterKey);
    setTempOpenrouterKey(storedOpenrouterKey);
    
    const stored = localStorage.getItem('github-agent:sessions');
    if (stored) {
      try {
        const parsed: ChatSession[] = JSON.parse(stored);
        setSessions(parsed);
        if (parsed.length > 0) {
          setActiveSessionId(parsed[0].id);
          setMessages(parsed[0].messages);
          lastSavedStrRef.current = JSON.stringify(parsed[0].messages);
        } else {
          setActiveSessionId(Date.now().toString());
        }
      } catch (e) {
        console.error("Error parsing stored sessions:", e);
        setActiveSessionId(Date.now().toString());
      }
    } else {
      setActiveSessionId(Date.now().toString());
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save sessions to localStorage whenever messages or activeSessionId changes (debounced)
  useEffect(() => {
    // Avoid saving to localStorage or updating sessions list while the agent is streaming
    if (!mounted || !activeSessionId || status === 'streaming') return;

    const currentMessagesStr = JSON.stringify(messages);
    if (currentMessagesStr === lastSavedStrRef.current) return;

    const timerId = setTimeout(() => {
      lastSavedStrRef.current = currentMessagesStr;

      setSessions(prev => {
        let activeIdx = prev.findIndex(s => s.id === activeSessionId);
        
        let title = 'New Chat';
        if (messages.length > 0) {
          const firstUser = messages.find(m => m.role === 'user');
          const textPart = (firstUser?.parts?.find((p: any) => p.type === 'text') as any)?.text;
          if (textPart) {
            title = textPart.length > 30 ? textPart.substring(0, 30) + '...' : textPart;
          }
        }

        let newSessions = [...prev];
        if (activeIdx !== -1) {
          newSessions[activeIdx] = { 
            ...newSessions[activeIdx], 
            title: messages.length === 0 ? 'New Chat' : title, 
            messages 
          };
        } else if (messages.length > 0) {
          newSessions.unshift({
            id: activeSessionId,
            title,
            messages,
            createdAt: Date.now(),
          });
        }

        localStorage.setItem('github-agent:sessions', JSON.stringify(newSessions));
        return newSessions;
      });
    }, 500); // 500ms debounce

    return () => clearTimeout(timerId);
  }, [messages, activeSessionId, mounted, status]);



  // On mobile the sidebar is a drawer; close it once the user picks a chat
  // (or starts a new one) so it doesn't keep covering the conversation.
  const closeSidebarOnMobile = useCallback(() => {
    if (window.innerWidth < 768) setSidebarOpen(false);
  }, []);

  const handleNewChat = useCallback(() => {
    const newId = Date.now().toString();
    setActiveSessionId(newId);
    setMessages([]);
    lastSavedStrRef.current = '[]';
    setInput('');
    closeSidebarOnMobile();
  }, [setMessages, closeSidebarOnMobile]);

  const handleSelectSession = useCallback((session: ChatSession) => {
    setActiveSessionId(session.id);
    setMessages(session.messages);
    lastSavedStrRef.current = JSON.stringify(session.messages);
    setInput('');
    closeSidebarOnMobile();
  }, [setMessages, closeSidebarOnMobile]);

  const handleDeleteSession = useCallback((id: string, e: React.MouseEvent) => {
    e.stopPropagation();

    // Compute the next sessions list synchronously.
    const updated = sessions.filter(s => s.id !== id);
    localStorage.setItem('github-agent:sessions', JSON.stringify(updated));
    setSessions(updated);

    // Update active session if the deleted one was currently active.
    // All setters are called at the top-level of the event handler (not inside
    // another setter's updater) to avoid the React setState-during-render warning.
    if (activeSessionId === id) {
      if (updated.length > 0) {
        setActiveSessionId(updated[0].id);
        setMessages(updated[0].messages);
        lastSavedStrRef.current = JSON.stringify(updated[0].messages);
      } else {
        const newId = Date.now().toString();
        setActiveSessionId(newId);
        setMessages([]);
        lastSavedStrRef.current = '[]';
      }
    }
  }, [sessions, activeSessionId, setMessages]);

  const getActiveApiKey = () => {
    if (selectedProvider === 'openai') return openaiKey;
    if (selectedProvider === 'anthropic') return anthropicKey;
    if (selectedProvider === 'google') return geminiKey;
    if (selectedProvider === 'deepseek') return deepseekKey;
    if (selectedProvider === 'openrouter') return openrouterKey;
    return '';
  };

  const validateConfig = (): string => {
    if (!patToken) return 'GitHub PAT token is not configured. Open Settings → GitHub Config to add it.';
    const apiKey = getActiveApiKey();
    if (!apiKey) return `No API key set for ${PROVIDERS.find(p => p.id === selectedProvider)?.name ?? selectedProvider}. Open Settings → AI Providers to add it.`;
    return '';
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (input.trim() && status === 'ready') {
      const err = validateConfig();
      if (err) {
        setConfigError(err);
        return;
      }
      setConfigError('');
      sendMessage({ text: input });
      setInput('');
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    if (configError) setConfigError('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleStarterPrompt = (promptText: string) => {
    if (status === 'ready') {
      const err = validateConfig();
      if (err) {
        setConfigError(err);
        return;
      }
      setConfigError('');
      sendMessage({ text: promptText });
    }
  };

  const handleSaveSettings = () => {
    const pat = tempToken.trim();
    setPatToken(pat);
    localStorage.setItem('github-agent:pat', pat);

    setSelectedProvider(tempProvider);
    localStorage.setItem('github-agent:provider', tempProvider);

    setSelectedModel(tempModel);
    localStorage.setItem('github-agent:model', tempModel);

    setOpenaiKey(tempOpenaiKey.trim());
    localStorage.setItem('github-agent:key:openai', tempOpenaiKey.trim());

    setAnthropicKey(tempAnthropicKey.trim());
    localStorage.setItem('github-agent:key:anthropic', tempAnthropicKey.trim());

    setGeminiKey(tempGeminiKey.trim());
    localStorage.setItem('github-agent:key:gemini', tempGeminiKey.trim());

    setDeepseekKey(tempDeepseekKey.trim());
    localStorage.setItem('github-agent:key:deepseek', tempDeepseekKey.trim());

    setOpenrouterKey(tempOpenrouterKey.trim());
    localStorage.setItem('github-agent:key:openrouter', tempOpenrouterKey.trim());

    setConfigError('');
    setIsSettingsOpen(false);
  };

  // Discard in-progress edits and close the settings modal. Used by the
  // Cancel button, the mobile close (X) button, backdrop clicks, and Escape.
  const handleCloseSettings = useCallback(() => {
    setIsSettingsOpen(false);
    setTempToken(patToken);
    setTempProvider(selectedProvider);
    setTempModel(selectedModel);
    setTempOpenaiKey(openaiKey);
    setTempAnthropicKey(anthropicKey);
    setTempGeminiKey(geminiKey);
    setTempDeepseekKey(deepseekKey);
    setTempOpenrouterKey(openrouterKey);
  }, [patToken, selectedProvider, selectedModel, openaiKey, anthropicKey, geminiKey, deepseekKey, openrouterKey]);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseSettings();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSettingsOpen, handleCloseSettings]);

  const sessionsList = useMemo(() => {
    if (sessions.length === 0) {
      return (
        <div className="text-center py-8 text-neutral-600 text-xs italic">
          No sessions saved
        </div>
      );
    }
    return sessions.map(s => {
      const isActive = s.id === activeSessionId;
      return (
        <div
          key={s.id}
          onClick={() => handleSelectSession(s)}
          className={`group flex items-center justify-between gap-1 px-3 py-2.5 min-h-11 rounded-xl cursor-pointer transition-all duration-155 border ${
            isActive
              ? 'bg-neutral-800/50 text-white border-neutral-700/30'
              : 'border-transparent text-neutral-400 hover:bg-neutral-800/20 hover:text-neutral-200'
          }`}
        >
          <div className="flex flex-1 items-center gap-2.5 min-w-0">
            <span className="text-xs truncate font-medium tracking-wide leading-none">{s.title}</span>
          </div>
          <button
            onClick={(e) => handleDeleteSession(s.id, e)}
            aria-label="Delete chat"
            className="p-2 -mr-1.5 rounded-lg flex-shrink-0 opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-neutral-800 text-neutral-500 hover:text-rose-400 transition-all"
            title="Delete Chat"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
      );
    });
  }, [sessions, activeSessionId, handleSelectSession, handleDeleteSession]);

  if (!mounted) {
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-[#0b0b0c] text-neutral-400">
        <svg className="animate-spin h-6 w-6 text-indigo-500" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      </div>
    );
  }


  return (
    <div className="flex h-dvh w-full bg-[#0d0d0f] text-neutral-100 font-sans antialiased overflow-hidden">
      {/* Settings Modal */}
      {isSettingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 sm:p-4 transition-all duration-300"
          onClick={(e) => { if (e.target === e.currentTarget) handleCloseSettings(); }}
        >
          {/* Modal card — full-screen bottom sheet on mobile, centered card on sm+ */}
          <div className="bg-[#121214] border border-neutral-800/80 w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
               style={{ maxHeight: '92dvh' }}>

            {/* ── Mobile header bar with title + close ── */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800/60 sm:hidden flex-shrink-0">
              <span className="text-sm font-bold text-white">Settings</span>
              <button
                onClick={handleCloseSettings}
                aria-label="Close settings"
                className="p-2.5 -mr-2 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* ── Inner layout: tab rail (left on md, top on sm) + content ── */}
            <div className="flex flex-col sm:flex-row flex-1 min-h-0">

              {/* Tab rail */}
              <div className="bg-[#0c0c0e]/80 border-b sm:border-b-0 sm:border-r border-neutral-800/60 flex-shrink-0 sm:w-48 sm:p-4 sm:flex sm:flex-col sm:gap-1.5">
                {/* Desktop title */}
                <div className="hidden sm:block mb-4 px-2">
                  <h3 className="text-sm font-bold text-white tracking-wide">Settings</h3>
                  <p className="text-[10px] text-neutral-500 mt-0.5">Manage credentials &amp; keys</p>
                </div>

                {/* Tabs — horizontal scrolling strip on mobile, vertical list on sm+ */}
                <div className="flex sm:flex-col gap-1 overflow-x-auto scrollbar-none px-4 py-2 sm:p-0">
                  <button
                    onClick={() => setSettingsTab('github')}
                    className={`flex items-center gap-2 px-3 py-2 min-h-11 sm:min-h-0 sm:py-2.5 rounded-xl text-xs font-semibold transition-all shrink-0 sm:w-full text-left whitespace-nowrap ${
                      settingsTab === 'github'
                        ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/25'
                        : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/40 border border-transparent'
                    }`}
                  >
                    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
                      <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482C19.138 20.193 22 16.44 22 12.017 22 6.484 17.522 2 12 2z" />
                    </svg>
                    <span>GitHub Config</span>
                  </button>

                  <button
                    onClick={() => setSettingsTab('ai')}
                    className={`flex items-center gap-2 px-3 py-2 min-h-11 sm:min-h-0 sm:py-2.5 rounded-xl text-xs font-semibold transition-all shrink-0 sm:w-full text-left whitespace-nowrap ${
                      settingsTab === 'ai'
                        ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/25'
                        : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/40 border border-transparent'
                    }`}
                  >
                    <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                    </svg>
                    <span>AI Providers</span>
                  </button>
                </div>
              </div>

              {/* Content pane — scrollable */}
              <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-[#121214]">
                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 scrollbar-thin">

                  {/* ── GitHub Config Tab ── */}
                  <div className={settingsTab === 'github' ? 'space-y-4' : 'hidden'}>
                    <div>
                      <h4 className="text-sm sm:text-base font-bold text-white">GitHub Integration</h4>
                      <p className="text-xs text-neutral-400 mt-0.5">Configure your fine-grained or classic Personal Access Token (PAT).</p>
                    </div>

                    <div className="bg-[#0b0b0c] border border-neutral-800/80 rounded-xl p-3.5 sm:p-4 space-y-3">
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-neutral-300">
                          GitHub PAT Token <span className="text-rose-400">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showKeys['pat'] ? 'text' : 'password'}
                            value={tempToken}
                            onChange={e => setTempToken(e.target.value)}
                            placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                            autoCapitalize="off"
                            autoCorrect="off"
                            autoComplete="off"
                            spellCheck={false}
                            className="w-full bg-[#131315] border border-neutral-700/80 hover:border-neutral-600 focus:border-indigo-500 text-base sm:text-xs text-white rounded-lg pl-3 pr-11 py-2.5 focus:outline-none transition-all font-mono shadow-inner"
                          />
                          <button
                            type="button"
                            onClick={() => toggleKeyVisibility('pat')}
                            className="absolute right-1 top-1/2 -translate-y-1/2 p-2.5 text-neutral-500 hover:text-neutral-300 transition-colors"
                          >
                            {showKeys['pat'] ? (
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.542-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                              </svg>
                            ) : (
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                            )}
                          </button>
                        </div>
                      </div>

                      {tempToken.trim() ? (
                        <div className="flex items-center gap-2 text-[11px] text-emerald-400 bg-emerald-500/5 border border-emerald-500/15 px-3 py-2 rounded-lg">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse flex-shrink-0"></span>
                          Token configured and ready.
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-[11px] text-amber-400 bg-amber-500/5 border border-amber-500/15 px-3 py-2 rounded-lg">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0"></span>
                          No token entered. Token is required to interact with repos.
                        </div>
                      )}
                    </div>

                    <div className="text-[11px] text-neutral-400 bg-neutral-900/30 border border-neutral-800/60 p-3.5 sm:p-4 rounded-xl leading-relaxed space-y-2">
                      <div className="font-semibold text-neutral-300 flex items-center gap-1.5">
                        <svg className="w-3.5 h-3.5 text-indigo-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        Token Permissions Checklist:
                      </div>
                      <ul className="list-disc list-inside space-y-1 pl-1 text-neutral-400">
                        <li>Select the repositories the agent will operate on.</li>
                        <li>Grant <strong>Contents</strong> (read &amp; write) to allow editing.</li>
                        <li>Grant <strong>Metadata</strong> (read-only) for repo metadata.</li>
                      </ul>
                      <div className="pt-2 border-t border-neutral-800/40">
                        Generate tokens at <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline inline-flex items-center gap-0.5">GitHub Developer Settings <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg></a>.
                      </div>
                    </div>
                  </div>

                  {/* ── AI Providers Tab ── */}
                  <div className={settingsTab === 'ai' ? 'space-y-4' : 'hidden'}>
                    <div>
                      <h4 className="text-sm sm:text-base font-bold text-white">AI Providers</h4>
                      <p className="text-xs text-neutral-400 mt-0.5">Set your active AI model and manage API keys for all providers.</p>
                    </div>

                    {/* Provider + Model selectors — stacked on mobile, side by side on sm+ */}
                    <div className="bg-[#0b0b0c] border border-neutral-800/80 rounded-xl p-3.5 sm:p-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-neutral-300">Active AI Provider</label>
                          <div className="relative">
                            <select
                              value={tempProvider}
                              onChange={e => handleTempProviderChange(e.target.value)}
                              className="w-full bg-[#131315] border border-neutral-700/80 text-base sm:text-xs text-white rounded-lg pl-3 pr-9 py-2.5 focus:outline-none focus:border-indigo-500 cursor-pointer hover:border-neutral-600 transition-all font-medium appearance-none"
                            >
                              {PROVIDERS.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </select>
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400">
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                              </svg>
                            </div>
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-neutral-300">Default Model</label>
                          <div className="relative">
                            <select
                              value={tempModel}
                              onChange={e => setTempModel(e.target.value)}
                              className="w-full bg-[#131315] border border-neutral-700/80 text-base sm:text-xs text-white rounded-lg pl-3 pr-9 py-2.5 focus:outline-none focus:border-indigo-500 cursor-pointer hover:border-neutral-600 transition-all font-medium font-mono appearance-none"
                            >
                              {MODELS[tempProvider]?.map(m => (
                                <option key={m.id} value={m.id}>{m.name}</option>
                              ))}
                            </select>
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400">
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                              </svg>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* API Keys */}
                    <div className="bg-[#0b0b0c] border border-neutral-800/80 rounded-xl p-3.5 sm:p-4 space-y-4">
                      <div className="border-b border-neutral-800/60 pb-2">
                        <h5 className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">API Keys</h5>
                      </div>

                      <div className="space-y-3.5">
                        {/* Reusable key row — render each provider's key field */}
                        {[
                          { id: 'openai',    label: 'OpenAI API Key',        placeholder: 'sk-or-xxxxxxxxxxxxxxxxxxxx', value: tempOpenaiKey,    setter: setTempOpenaiKey },
                          { id: 'anthropic', label: 'Anthropic API Key',     placeholder: 'sk-ant-xxxxxxxxxxxxxxxxxxxx', value: tempAnthropicKey,  setter: setTempAnthropicKey },
                          { id: 'google',    label: 'Google Gemini API Key', placeholder: 'AIzaSy-xxxxxxxxxxxxxxxxxxxx', value: tempGeminiKey,     setter: setTempGeminiKey },
                          { id: 'deepseek',  label: 'DeepSeek API Key',      placeholder: 'ds-xxxxxxxxxxxxxxxxxxxx',    value: tempDeepseekKey,   setter: setTempDeepseekKey },
                          { id: 'openrouter', label: 'OpenRouter API Key',    placeholder: 'sk-or-v1-xxxxxxxxxxxxxxxxxxxx', value: tempOpenrouterKey, setter: setTempOpenrouterKey },
                        ].map(({ id, label, placeholder, value, setter }) => (
                          <div key={id} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-neutral-300 flex items-center gap-1.5 min-w-0 truncate">
                                {label}
                                {tempProvider === id && (
                                  <span className="text-[9px] bg-indigo-500/10 text-indigo-400 px-1.5 py-0.5 rounded-full border border-indigo-500/20 font-bold uppercase tracking-wide flex-shrink-0">Active</span>
                                )}
                              </span>
                              <span className="text-[10px] text-neutral-500 flex items-center gap-1 flex-shrink-0">
                                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${value.trim() ? 'bg-emerald-500' : 'bg-neutral-600'}`}></span>
                                {value.trim() ? 'Set' : 'Empty'}
                              </span>
                            </div>
                            <div className="relative">
                              <input
                                type={showKeys[id] ? 'text' : 'password'}
                                value={value}
                                onChange={e => setter(e.target.value)}
                                placeholder={placeholder}
                                autoCapitalize="off"
                                autoCorrect="off"
                                autoComplete="off"
                                spellCheck={false}
                                className="w-full bg-[#131315] border border-neutral-700/80 focus:border-indigo-500 text-base sm:text-xs text-white rounded-lg pl-3 pr-11 py-2.5 focus:outline-none transition-all font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => toggleKeyVisibility(id)}
                                className="absolute right-1 top-1/2 -translate-y-1/2 p-2.5 text-neutral-500 hover:text-neutral-300 transition-colors"
                              >
                                {showKeys[id] ? (
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.542-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                                  </svg>
                                ) : (
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                  </svg>
                                )}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                </div>

                {/* Footer Actions */}
                <div className="px-3.5 pt-3.5 sm:p-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-neutral-800/60 bg-[#0c0c0e]/80 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 flex-shrink-0">
                  <button
                    onClick={handleCloseSettings}
                    className="px-4 py-2 min-h-11 sm:min-h-0 flex-1 sm:flex-none rounded-xl text-xs font-semibold text-neutral-400 hover:text-white hover:bg-neutral-800/60 transition-all active:scale-[0.98]"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveSettings}
                    className="px-5 py-2 min-h-11 sm:min-h-0 flex-1 sm:flex-none rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-all shadow-md active:scale-[0.98]"
                  >
                    Save Settings
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}




      {/* Sidebar Overlay (Mobile) */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/55 z-20 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`${
          !mounted
            ? 'w-0 -translate-x-full md:w-64 md:translate-x-0'
            : sidebarOpen
              ? 'w-[min(85vw,16rem)] translate-x-0'
              : 'w-0 -translate-x-full'
        } absolute md:relative border-neutral-800/60 bg-[#131315] flex flex-col transition-all duration-300 ease-in-out overflow-hidden z-30 h-full shrink-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] ${
          !mounted
            ? 'md:border-r'
            : sidebarOpen
              ? 'border-r'
              : ''
        }`}
      >
        {/* Sidebar Header */}
        <div className="p-3.5 flex items-center justify-between border-b border-neutral-800/40">
          <span className="text-xs font-semibold tracking-wider text-neutral-400 uppercase select-none">
            Chat Sessions
          </span>
          <button
            onClick={handleNewChat}
            title="New Chat"
            aria-label="New chat"
            className="p-2.5 -mr-1 rounded-lg hover:bg-neutral-800/70 text-neutral-300 hover:text-white transition-all scale-100 hover:scale-105 active:scale-95 border border-neutral-800/40"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
          </button>
        </div>

        {/* Sessions list */}
        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1 scrollbar-thin">
          {sessionsList}
        </div>

        {/* Sidebar Footer (Settings) */}
        <div className="p-3 border-t border-neutral-800/40 bg-[#101012]">
          <button 
            onClick={() => {
              setTempToken(patToken);
              setTempProvider(selectedProvider);
              setTempModel(selectedModel);
              setTempOpenaiKey(openaiKey);
              setTempAnthropicKey(anthropicKey);
              setTempGeminiKey(geminiKey);
              setTempDeepseekKey(deepseekKey);
              setTempOpenrouterKey(openrouterKey);
              setIsSettingsOpen(true);
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 min-h-11 rounded-lg hover:bg-neutral-800/60 transition-colors group"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-md bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-400 group-hover:text-indigo-400 transition-colors">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <span className="text-[12px] font-medium text-neutral-300 group-hover:text-white transition-colors">
                Settings
              </span>
            </div>
            <svg className="w-3.5 h-3.5 text-neutral-600 group-hover:text-neutral-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Main Chat Container */}
      <div className="flex-1 flex flex-col overflow-hidden h-full bg-[#0a0a0c] relative z-10">
        {/* Navigation Bar */}
        <header className="min-h-14 border-b border-neutral-800/40 flex items-center justify-between gap-2 px-3 sm:px-4 pt-[env(safe-area-inset-top)] bg-[#0d0d0f]">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label="Toggle sidebar"
              className="p-2.5 -ml-1.5 rounded-lg hover:bg-neutral-800 text-neutral-300 hover:text-white transition-colors md:hidden flex-shrink-0"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              title={sidebarOpen ? "Collapse Sidebar" : "Expand Sidebar"}
              aria-label="Toggle sidebar"
              className="hidden md:block p-2.5 rounded-lg hover:bg-neutral-800 text-neutral-300 hover:text-white transition-colors flex-shrink-0"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h12M4 18h16" />
              </svg>
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold tracking-wide text-neutral-200 whitespace-nowrap">Git Agent</span>
              <span className="text-[10px] font-mono bg-indigo-500/10 text-indigo-400 px-1.5 py-0.5 rounded border border-indigo-500/20 truncate max-w-36 sm:max-w-64">
                {selectedModel}
              </span>
            </div>
          </div>

          <button
            onClick={handleNewChat}
            className="flex items-center gap-1.5 px-3 py-2.5 sm:py-1.5 min-h-11 sm:min-h-0 flex-shrink-0 rounded-lg bg-neutral-800/40 hover:bg-neutral-800 text-xs font-medium text-neutral-300 hover:text-white border border-neutral-800/50 transition-all scale-100 active:scale-95"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            <span className='hidden sm:block'>New Chat</span>
          </button>
        </header>

        {/* Message Feed Area */}
        <MessageScrollerProvider autoScroll>
          <MessageScroller className="flex-1">
            <MessageScrollerViewport className="px-3 py-4 sm:px-4 sm:py-6 md:px-8">
              <MessageScrollerContent aria-busy={status !== 'ready'}>
                {messages.length === 0 ? (
                  <MessageScrollerItem messageId="empty-state">
                    {/* Empty State / Welcome Screen */}
                    <div className="max-w-2xl mx-auto h-full flex flex-col justify-center items-center py-8 sm:py-12 px-2 sm:px-4 space-y-6 sm:space-y-8">
                      <div className="relative group">
                        <div className="absolute -inset-1.5 rounded-3xl bg-gradient-to-r from-indigo-500 to-violet-500 opacity-20 blur-xl group-hover:opacity-30 transition duration-500"></div>
                        <div className="relative w-16 h-16 rounded-2xl bg-[#141417] border border-neutral-800/80 flex items-center justify-center text-white shadow-xl">
                          <svg className="w-9 h-9 text-indigo-400 group-hover:text-indigo-300 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                        </div>
                      </div>

                      <div className="text-center space-y-2">
                        <p className="text-base sm:text-lg font-semibold text-neutral-200 tracking-tight">Ask Git Agent</p>
                        <p className="text-xs sm:text-sm text-neutral-500 max-w-xs sm:max-w-sm leading-relaxed">
                          Explore repositories, analyze issues, review pull requests, and more.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-xl">
                        {STARTER_PROMPTS.map((starter, idx) => (
                          <button
                            type="button"
                            key={idx}
                            onClick={() => handleStarterPrompt(starter.prompt)}
                            className="p-3.5 sm:p-4 w-full text-left rounded-2xl bg-[#131315]/40 hover:bg-[#131315]/80 border border-neutral-800 hover:border-neutral-700/60 cursor-pointer transition-all duration-200 group flex items-start gap-3.5 shadow-sm hover:scale-[1.01] active:scale-[0.99]"
                          >
                            <div className="p-2 rounded-xl bg-neutral-900/60 border border-neutral-800 group-hover:bg-neutral-900 transition-colors flex-shrink-0">
                              {starter.icon}
                            </div>
                            <div className="text-left space-y-0.5">
                              <div className="text-xs font-semibold text-neutral-200 group-hover:text-white transition-colors">
                                {starter.label}
                              </div>
                              <div className="text-[11px] text-neutral-400 leading-tight">
                                {starter.desc}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </MessageScrollerItem>
                ) : (
                  /* Conversation Messages */
                  <div className="max-w-2xl lg:max-w-3xl mx-auto space-y-5 sm:space-y-6 w-full min-w-0">
                    {messages.map((message, messageIndex) => {
                      const isUser = message.role === 'user';
                      const isLastMessage = messageIndex === messages.length - 1;
                      return (
                        <MessageScrollerItem
                          key={message.id}
                          messageId={message.id}
                          scrollAnchor={isUser}
                        >
                          {isUser ? (
                            /* User Bubble */
                            <div className="flex justify-end">
                              <div className="max-w-[92%] sm:max-w-[85%] rounded-2xl bg-neutral-800/70 border border-neutral-700/30 px-3.5 sm:px-4 py-3 text-sm sm:text-[13.5px] text-neutral-200 shadow-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
                                {message.parts.map((part, index) =>
                                  part.type === 'text' ? <span key={index}>{part.text}</span> : null
                                )}
                              </div>
                            </div>
                          ) : (
                            /* Assistant Response */
                            <div className="flex gap-3 sm:gap-4 items-start min-w-0">
                              <div className="flex-shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-indigo-950/40 border border-indigo-800/30 flex items-center justify-center text-indigo-400">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                                </svg>
                              </div>
                              <div className="flex-1 min-w-0 space-y-3 overflow-hidden text-sm sm:text-[13.5px] text-neutral-200 leading-relaxed pt-0.5">
                                {message.parts.map((part, index) => {
                                  if (part.type === 'text') {
                                    return <Markdown key={index} text={part.text} />;
                                  }
                                  if (isToolUIPart(part)) {
                                    return <ToolInvocation key={index} part={part} />;
                                  }
                                  return null;
                                })}

                                {status !== 'ready' && isLastMessage && (
                                  <div className="flex items-center gap-1.5 py-1 px-1 mt-2">
                                    <div className="w-1.5 h-1.5 bg-neutral-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                                    <div className="w-1.5 h-1.5 bg-neutral-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                                    <div className="w-1.5 h-1.5 bg-neutral-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </MessageScrollerItem>
                      );
                    })}

                    {/* Loader when no assistant message yet */}
                    {status !== 'ready' && !lastMessageIsAssistant && (
                      <MessageScrollerItem messageId="loading-indicator">
                        <div className="flex gap-3 sm:gap-4 items-start min-w-0">
                          <div className="flex-shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-indigo-950/40 border border-indigo-800/30 flex items-center justify-center text-indigo-400">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <div className="flex items-center gap-1.5 py-3.5 px-1">
                            <div className="w-1.5 h-1.5 bg-neutral-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                            <div className="w-1.5 h-1.5 bg-neutral-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                            <div className="w-1.5 h-1.5 bg-neutral-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                          </div>
                        </div>
                      </MessageScrollerItem>
                    )}
                  </div>
                )}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>




        {/* Input Bar Section */}
        <div className="border-t border-neutral-800/40 bg-[#0d0d0f]/50 px-3 pt-3 sm:px-4 sm:pt-4 md:px-8 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="max-w-2xl lg:max-w-3xl mx-auto relative">
            {/* Config error / PAT missing banner */}
            {configError && (
              <div className="flex items-start gap-2.5 mb-3 px-3.5 py-2.5 rounded-xl bg-amber-500/5 border border-amber-500/20 text-[11.5px] text-amber-300 leading-relaxed">
                <svg className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <span className="min-w-0 flex-1">{configError}</span>
                <button
                  onClick={() => {
                    setConfigError('');
                    setTempToken(patToken);
                    setTempProvider(selectedProvider);
                    setTempModel(selectedModel);
                    setTempOpenaiKey(openaiKey);
                    setTempAnthropicKey(anthropicKey);
                    setTempGeminiKey(geminiKey);
                    setTempDeepseekKey(deepseekKey);
                    setTempOpenrouterKey(openrouterKey);
                    setSettingsTab(!patToken ? 'github' : 'ai');
                    setIsSettingsOpen(true);
                  }}
                  className="ml-auto flex-shrink-0 text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 underline underline-offset-2 transition-colors whitespace-nowrap"
                >
                  Open Settings
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="relative">
              <TextareaAutosize
                ref={textareaRef}
                value={input}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                minRows={1}
                maxRows={8}
                disabled={status !== 'ready'}
                placeholder="Ask Git Agent..."
                enterKeyHint="send"
                className="w-full rounded-2xl bg-[#131315] border border-neutral-800/70 focus:border-indigo-500/40 focus:ring-1 focus:ring-indigo-500/10 focus:outline-none pl-4 pr-14 sm:pr-12 py-3.5 text-base sm:text-[13.5px] text-neutral-100 placeholder-neutral-500 resize-none max-h-40 sm:max-h-48 overflow-y-auto block shadow-lg leading-normal"
              />

              <button
                type="submit"
                disabled={status !== 'ready' || !input.trim()}
                aria-label="Send message"
                className={`absolute right-2 bottom-2 w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-xl border transition-all duration-150 ${
                  input.trim() && status === 'ready'
                    ? 'bg-indigo-600 border-indigo-500 text-white hover:bg-indigo-500 shadow-md scale-100 active:scale-95'
                    : 'bg-neutral-800 border-neutral-800/60 text-neutral-600 cursor-not-allowed'
                }`}
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            
            {/* <div className="text-center mt-2.5 text-[10px] text-neutral-500 tracking-wide font-medium">
              Git Agent can fetch repositories, issues, and execute tools to assist you.
            </div> */}
          </div>
        </div>
      </div>
    </div>
  );
}

// CodeBlock component for syntax highlighting
function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-3 sm:my-4 rounded-xl overflow-hidden border border-neutral-800 bg-[#0d0d0f] shadow-sm max-w-full">
      <div className="flex items-center justify-between px-3 sm:px-4 py-1.5 sm:py-2 bg-[#161618] border-b border-neutral-800">
        <span className="text-xs font-medium text-neutral-400 lowercase truncate">{language || 'text'}</span>
        <button
          onClick={copyToClipboard}
          className="text-xs font-medium text-neutral-500 hover:text-neutral-300 transition-colors flex items-center gap-1.5 p-1.5 -mr-1 flex-shrink-0"
        >
          {copied ? (
            <>
              <svg className="w-3.5 h-3.5 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              <span className="text-green-500">Copied!</span>
            </>
          ) : (
            <>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              Copy
            </>
          )}
        </button>
      </div>
      <div className="p-3 sm:p-4 overflow-x-auto">
        <pre className="!my-0 !bg-transparent !p-0">
          <code className={`language-${language} text-xs sm:text-[13px] font-mono leading-relaxed text-neutral-300`}>
            {code}
          </code>
        </pre>
      </div>
    </div>
  );
}

// Markdown custom parsing component
const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown-body text-sm sm:text-[13.5px] min-w-0">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const isBlock = match || String(children).includes('\n');
            if (isBlock) {
              return <CodeBlock code={String(children).replace(/\n$/, '')} language={match?.[1] || 'text'} />;
            }
            return (
              <code className="px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-200 text-[11.5px] font-mono font-medium border border-neutral-700/30 [overflow-wrap:anywhere]" {...props}>
                {children}
              </code>
            );
          },
          table({children}) {
            return <div className="overflow-x-auto my-4 scrollbar-thin"><table className="min-w-full divide-y divide-neutral-800 border border-neutral-800 rounded-lg">{children}</table></div>;
          },
          thead({children}) {
            return <thead className="bg-[#131315] text-neutral-400 text-xs uppercase tracking-wider">{children}</thead>;
          },
          tbody({children}) {
            return <tbody className="divide-y divide-neutral-800 bg-[#0d0d0f]">{children}</tbody>;
          },
          td({children}) {
            return <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm text-neutral-300 whitespace-nowrap">{children}</td>;
          },
          th({children}) {
            return <th className="px-3 sm:px-4 py-3 text-left font-medium whitespace-nowrap">{children}</th>;
          },
          p({children}) {
            return <p className="mb-3 leading-relaxed text-neutral-300">{children}</p>;
          },
          ul({children}) {
            return <ul className="list-disc pl-4 sm:pl-5 mb-3 space-y-1 text-neutral-300">{children}</ul>;
          },
          ol({children}) {
            return <ol className="list-decimal pl-5 mb-3 space-y-1 text-neutral-300">{children}</ol>;
          },
          li({children}) {
            return <li>{children}</li>;
          },
          h1({children}) {
            return <h1 className="text-lg sm:text-xl font-bold mt-4 mb-2 text-white border-b border-neutral-800 pb-1">{children}</h1>;
          },
          h2({children}) {
            return <h2 className="text-base sm:text-lg font-bold mt-3.5 mb-1.5 text-white">{children}</h2>;
          },
          h3({children}) {
            return <h3 className="text-sm sm:text-base font-semibold mt-3 mb-1 text-neutral-200">{children}</h3>;
          },
          a({children, href}) {
            return <a href={href} className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2 transition-colors [overflow-wrap:anywhere]" target="_blank" rel="noopener noreferrer">{children}</a>;
          },
          blockquote({children}) {
            return <blockquote className="border-l-2 border-indigo-500 pl-3 sm:pl-4 py-0.5 my-3 text-neutral-400 italic bg-indigo-950/10 rounded-r-md">{children}</blockquote>;
          },
          hr() {
            return <hr className="my-4 border-neutral-800" />;
          }
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});

// Collapsible custom tool calls representation component
function ToolInvocation({ part }: { part: any }) {
  const [collapsed, setCollapsed] = useState(true);
  const toolName = part.toolName;
  const state = part.state;

  // Determine display properties based on tool lifecycle state:
  // input-streaming → LLM is still generating the tool arguments (token by token)
  // input-available  → Arguments are ready, tool is executing
  // output-available → Tool has finished and returned a result
  let title: string;
  let statusColor: string;
  let icon: React.ReactNode;

  if (state === 'output-available') {
    title = `Executed: ${toolName}`;
    statusColor = "text-emerald-400 bg-emerald-500/10 border-emerald-500/20";
    icon = (
      <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
    );
  } else if (state === 'input-streaming') {
    // Tool input is still being streamed — show a subtle pulsing indicator, not a full spinner,
    // so the UI doesn't feel stuck during large payloads (e.g. create_or_update_file content)
    title = `Preparing: ${toolName}...`;
    statusColor = "text-neutral-400 bg-neutral-500/10 border-neutral-500/20";
    icon = (
      <span className="flex gap-[3px] items-center">
        <span className="w-1 h-1 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '0ms' }} />
        <span className="w-1 h-1 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '120ms' }} />
        <span className="w-1 h-1 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '240ms' }} />
      </span>
    );
  } else {
    // input-available — arguments ready, executing
    title = `Calling: ${toolName}...`;
    statusColor = "text-indigo-400 bg-indigo-500/10 border-indigo-500/20";
    icon = (
      <svg className="animate-spin h-3.5 w-3.5 text-indigo-400" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
      </svg>
    );
  }

  return (
    <div className="rounded-xl border border-neutral-800/80 bg-[#121214]/60 overflow-hidden backdrop-blur-sm shadow-sm w-full min-w-0 max-w-full sm:max-w-xl">
      <div
        onClick={() => setCollapsed(!collapsed)}
        className="flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-11 cursor-pointer hover:bg-neutral-800/30 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex-shrink-0 flex items-center">{icon}</span>
          <span className="text-xs font-mono font-medium text-neutral-300 truncate">{title}</span>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className={`hidden min-[420px]:inline-flex text-[10px] font-mono px-2 py-0.5 rounded-full border ${statusColor} select-none`}>
            {state}
          </span>
          <svg
            className={`w-3.5 h-3.5 text-neutral-500 transition-transform duration-200 ${collapsed ? '' : 'rotate-180'}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {!collapsed && (
        <div className="px-4 pb-4 pt-2 border-t border-neutral-800/60 bg-[#0b0b0c] font-mono text-[10.5px] space-y-3">
          {/* Only show arguments panel once streaming is done to avoid jank from rapid partial-JSON updates */}
          {state !== 'input-streaming' && part.input && (
            <div>
              <div className="text-[9.5px] text-neutral-500 font-semibold mb-1 uppercase tracking-wider">Arguments</div>
              <pre className="overflow-x-auto p-2.5 bg-neutral-900/80 rounded-lg border border-neutral-800 text-neutral-300 max-h-36 scrollbar-thin">
                {JSON.stringify(part.input, null, 2)}
              </pre>
            </div>
          )}
          {state === 'input-streaming' && (
            <div className="text-[10px] text-neutral-500 italic py-1">Generating arguments...</div>
          )}
          {state === 'output-available' && part.output && (
            <div>
              <div className="text-[9.5px] text-neutral-500 font-semibold mb-1 uppercase tracking-wider">Result</div>
              <pre className="overflow-x-auto p-2.5 bg-neutral-900/80 rounded-lg border border-neutral-800 text-neutral-300 max-h-56 scrollbar-thin">
                {JSON.stringify(part.output, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}