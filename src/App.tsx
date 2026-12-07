import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  FileText,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
} from 'lucide-react';
import { AcousticStage } from './components/AcousticStage';
import {
  LANGUAGE_OPTIONS,
  WON_PROFILE,
  type SupportedLanguageCode,
} from './data/wonProfile';
import { useWonnyLive } from './hooks/useWonnyLive';

export default function App() {
  const {
    status,
    errorMessage,
    isMuted,
    hasMicrophone,
    isAssistantSpeaking,
    isProcessingTurn,
    language,
    transcript,
    audioLevelsRef,
    connect,
    disconnect,
    toggleMute,
    changeLanguage,
    sendTextPrompt,
    clearTranscript,
  } = useWonnyLive();

  const [draftMessage, setDraftMessage] = useState('');
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const activeLanguageOption =
    LANGUAGE_OPTIONS.find((item) => item.code === language) ?? LANGUAGE_OPTIONS[0];

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [transcript]);

  const handleSubmitText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftMessage.trim();
    if (!trimmed) return;
    setDraftMessage('');
    await sendTextPrompt(trimmed);
  };

  const handleSamplePrompt = async (prompt: string) => {
    await sendTextPrompt(prompt);
  };

  const statusLabel = (() => {
    if (status === 'connecting') return 'Establishing voice session…';
    if (status === 'connected') {
      if (isAssistantSpeaking) return 'Rayquaza is speaking';
      if (isProcessingTurn) return 'Rayquaza is responding…';
      if (!hasMicrophone) return 'Audio active · Text inquiry mode';
      if (isMuted) return 'Microphone muted · Listening paused';
      return 'Listening · Speak naturally';
    }
    if (status === 'error') return 'Session interrupted';
    return 'Ready · Male professional voice';
  })();

  return (
    <div className="min-h-screen bg-[#FBF8F1] text-[#1B1A17]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-[#E3DCCB] bg-[#FBF8F1]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4 lg:px-10">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#assistant"
            className="font-serif text-2xl font-medium tracking-tight text-[#1B1A17] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E2E2B]"
          >
            Rayquaza
          </a>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-normal text-[#666159]"
          >
            <a
              href="#assistant"
              className="hover:text-[#1B1A17] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Assistant
            </a>
            <a
              href="#profile"
              className="hover:text-[#1B1A17] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Profile
            </a>
            <a
              href="#experience"
              className="hover:text-[#1B1A17] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Experience
            </a>
            <a
              href="#education"
              className="hover:text-[#1B1A17] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Education
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <a
              href={WON_PROFILE.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border border-[#1B1A17]/20 bg-[#F4EFE3] px-4 py-2 text-xs font-medium text-[#1B1A17] hover:border-[#1E2E2B] hover:bg-[#EAE2D0] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2E2B]"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Resume PDF</span>
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 lg:px-10">
        {/* Section 1: Hero & Real-Time Voice Studio */}
        <section id="assistant" className="pt-12 pb-16 lg:pt-16 lg:pb-20">
          {/* Quiet unboxed metadata kicker */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tracking-wide text-[#666159]">
            <span>{WON_PROFILE.fullName}</span>
            <span aria-hidden="true">·</span>
            <span>{WON_PROFILE.location}</span>
            <span aria-hidden="true">·</span>
            <span>French · English · Spanish · Portuguese · Korean</span>
          </div>

          <h1 className="mt-4 max-w-3xl font-serif text-4xl leading-[1.12] font-normal tracking-tight text-[#1B1A17] sm:text-5xl lg:text-[3.5rem]">
            Speak directly with Rayquaza, GUI’s multilingual voice assistant.
          </h1>

          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[#666159]">
            Ask about Guillaume “GUI” Tizzian’s retail leadership at Leroy Merlin,
            supplier negotiation, commercial strategy, or ESCE Business School
            background—in any of five languages.
          </p>

          {/* Language Preference Bar (Interactive segmented controls) */}
          <div className="mt-8 border-t border-[#E3DCCB] pt-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs font-medium tracking-wide text-[#666159]">
                Conversation language
              </span>
              <div
                role="tablist"
                aria-label="Select conversation language"
                className="flex flex-wrap items-center gap-1.5 bg-[#F4EFE3] p-1 border border-[#E3DCCB]"
              >
                {LANGUAGE_OPTIONS.map((option) => {
                  const isActive = language === option.code;
                  return (
                    <button
                      key={option.code}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => changeLanguage(option.code as SupportedLanguageCode)}
                      className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1E2E2B] ${
                        isActive
                          ? 'bg-[#1E2E2B] text-[#FBF8F1]'
                          : 'text-[#666159] hover:text-[#1B1A17]'
                      }`}
                    >
                      {option.nativeLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2-Column Balanced Voice Studio */}
          <div className="mt-8 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Left Column: Acoustic Stage & Primary Voice Controls */}
            <div className="flex flex-col justify-between border border-[#E3DCCB] bg-[#F4EFE3]/60 p-8 lg:col-span-5">
              <div className="flex items-center justify-between text-xs text-[#666159]">
                <span className="inline-flex items-center gap-1.5">
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{statusLabel}</span>
                </span>
                <span className="tabular-nums">
                  {activeLanguageOption.label}
                </span>
              </div>

              <div className="my-6 flex flex-col items-center">
                <AcousticStage
                  status={status}
                  isMuted={isMuted}
                  isAssistantSpeaking={isAssistantSpeaking}
                  audioLevelsRef={audioLevelsRef}
                />
                <p className="mt-3 max-w-xs text-center text-xs leading-relaxed text-[#666159]">
                  {activeLanguageOption.greetingHint}
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="mb-4 border border-[#9A3412]/30 bg-[#9A3412]/5 px-4 py-3 text-xs leading-relaxed text-[#7C2D12]"
                >
                  {errorMessage}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3">
                {status === 'connected' || status === 'connecting' ? (
                  <>
                    <button
                      type="button"
                      onClick={toggleMute}
                      disabled={status === 'connecting' || !hasMicrophone}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[#1B1A17]/20 bg-[#FBF8F1] px-5 py-2.5 text-sm font-medium text-[#1B1A17] hover:bg-[#EAE2D0] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2E2B]"
                    >
                      {isMuted ? (
                        <>
                          <MicOff className="h-4 w-4" aria-hidden="true" />
                          <span>{hasMicrophone ? 'Unmute' : 'No Mic'}</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-4 w-4" aria-hidden="true" />
                          <span>Mute Mic</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={disconnect}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 bg-[#1E2E2B] px-6 py-2.5 text-sm font-medium text-[#FBF8F1] hover:bg-[#2A3F3B] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2E2B]"
                    >
                      <PhoneOff className="h-4 w-4" aria-hidden="true" />
                      <span>End Session</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => connect()}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 bg-[#1E2E2B] px-7 py-3 text-sm font-medium text-[#FBF8F1] hover:bg-[#2A3F3B] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2E2B]"
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>Start Voice Conversation</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Column: Live Transcript & Direct Inquiry */}
            <div className="flex flex-col justify-between border border-[#E3DCCB] bg-[#FBF8F1] p-8 lg:col-span-7">
              <div className="flex items-center justify-between border-b border-[#E3DCCB] pb-4">
                <h2 className="font-serif text-2xl font-normal text-[#1B1A17]">
                  Dialogue & Prompts
                </h2>
                {transcript.length > 0 && (
                  <button
                    type="button"
                    onClick={clearTranscript}
                    className="text-xs font-medium text-[#666159] hover:text-[#1B1A17] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Clear transcript
                  </button>
                )}
              </div>

              {/* Transcript or Suggested Prompts */}
              <div className="my-6 flex-1 overflow-y-auto max-h-[320px] pr-1">
                {transcript.length === 0 ? (
                  <div className="space-y-4">
                    <p className="text-xs text-[#666159]">
                      Start speaking after pressing Start Voice Conversation, or select a prompt below to hear Rayquaza respond:
                    </p>
                    <div className="divide-y divide-[#E3DCCB] border-y border-[#E3DCCB]">
                      {activeLanguageOption.samplePrompts.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => handleSamplePrompt(prompt)}
                          className="group flex w-full items-center justify-between gap-4 py-3.5 text-left text-sm text-[#1B1A17] hover:text-[#1E2E2B] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2E2B]"
                        >
                          <span className="leading-snug">{prompt}</span>
                          <ArrowUpRight
                            className="h-4 w-4 shrink-0 text-[#8C857B] group-hover:text-[#1E2E2B] transition-colors"
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5" aria-live="polite">
                    {transcript.map((entry) => (
                      <div key={entry.id} className="space-y-1">
                        <div className="text-xs font-medium tracking-wide text-[#8C857B]">
                          {entry.role === 'user' ? 'You' : 'Rayquaza'}
                        </div>
                        <p
                          className={`text-[15px] leading-relaxed ${
                            entry.role === 'assistant'
                              ? 'font-serif text-lg text-[#1B1A17]'
                              : 'text-[#666159]'
                          }`}
                        >
                          {entry.text}
                        </p>
                      </div>
                    ))}
                    <div ref={transcriptEndRef} />
                  </div>
                )}
              </div>

              {/* Optional Text Inquiry Input */}
              <form
                onSubmit={handleSubmitText}
                className="flex items-center gap-3 border-t border-[#E3DCCB] pt-4"
              >
                <label htmlFor="rayquaza-text-input" className="sr-only">
                  Ask Rayquaza a question in text
                </label>
                <input
                  id="rayquaza-text-input"
                  type="text"
                  value={draftMessage}
                  onChange={(e) => setDraftMessage(e.target.value)}
                  placeholder="Type a question in any of the 5 languages…"
                  className="min-h-[42px] flex-1 border border-[#E3DCCB] bg-[#F4EFE3]/50 px-3.5 py-2 text-sm text-[#1B1A17] placeholder:text-[#8C857B] focus:border-[#1E2E2B] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draftMessage.trim()}
                  className="inline-flex min-h-[42px] items-center gap-2 border border-[#1B1A17]/20 bg-[#F4EFE3] px-4 py-2 text-xs font-medium text-[#1B1A17] hover:bg-[#EAE2D0] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2E2B]"
                >
                  <span>Ask</span>
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Section 2: Profile & Key Achievement */}
        <section id="profile" className="border-t border-[#E3DCCB] py-16 lg:py-20">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-xs tracking-wide text-[#666159]">
                Executive Profile · {WON_PROFILE.targetRole}
              </p>
              <h2 className="mt-2 font-serif text-3xl font-normal text-[#1B1A17] sm:text-4xl">
                {WON_PROFILE.fullName}
              </h2>
              <p className="mt-5 max-w-2xl text-[15px] leading-[1.75] text-[#666159]">
                {WON_PROFILE.summaryProse}
              </p>

              <div className="mt-8 grid grid-cols-1 gap-6 border-t border-[#E3DCCB] pt-6 sm:grid-cols-2">
                <div>
                  <div className="text-xs text-[#8C857B]">Core Competencies</div>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#1B1A17]">
                    {WON_PROFILE.coreCompetencies.join(' · ')}
                  </p>
                </div>
                <div>
                  <div className="text-xs text-[#8C857B]">Sector Focus</div>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#1B1A17]">
                    {WON_PROFILE.passions.join(' · ')}
                  </p>
                </div>
              </div>
            </div>

            {/* Adjacent Quantitative Proof Block */}
            <div className="flex flex-col justify-between border border-[#E3DCCB] bg-[#F4EFE3]/60 p-8 lg:col-span-5">
              <div>
                <p className="text-xs tracking-wide text-[#666159]">
                  {WON_PROFILE.featuredAchievement.timeframe}
                </p>
                <div className="mt-3 font-serif text-5xl font-normal tracking-tight text-[#1E2E2B] tabular-nums">
                  {WON_PROFILE.featuredAchievement.metric}
                </div>
                <p className="mt-4 text-sm leading-relaxed text-[#666159]">
                  {WON_PROFILE.featuredAchievement.summary}
                </p>
              </div>
              <div className="mt-6 border-t border-[#E3DCCB] pt-4 text-xs text-[#666159]">
                Leroy Merlin · National Category Strategy
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Experience */}
        <section id="experience" className="border-t border-[#E3DCCB] py-16 lg:py-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-xs tracking-wide text-[#666159]">Career Progression</p>
              <h2 className="mt-2 font-serif text-3xl font-normal text-[#1B1A17]">
                Experience
              </h2>
            </div>

            <div className="divide-y divide-[#E3DCCB] border-t border-[#E3DCCB] lg:col-span-8 lg:border-t-0">
              {WON_PROFILE.experience.map((company) => (
                <div key={company.company} className="py-6 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-serif text-2xl font-medium text-[#1B1A17]">
                      {company.company}
                    </h3>
                    <span className="text-xs text-[#666159] tabular-nums">
                      {company.totalDuration} · {company.location}
                    </span>
                  </div>

                  <div className="mt-5 space-y-5">
                    {company.roles.map((role) => (
                      <div
                        key={`${company.company}-${role.title}`}
                        className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                      >
                        <div className="max-w-lg">
                          <div className="text-sm font-medium text-[#1B1A17]">
                            {role.title}
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-[#666159]">
                            {role.focus}
                          </p>
                        </div>
                        <div className="text-xs text-[#8C857B] whitespace-nowrap shrink-0 tabular-nums">
                          {role.period}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 4: Education */}
        <section id="education" className="border-t border-[#E3DCCB] py-16 lg:py-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-xs tracking-wide text-[#666159]">Academic Background</p>
              <h2 className="mt-2 font-serif text-3xl font-normal text-[#1B1A17]">
                Education
              </h2>
            </div>

            <div className="divide-y divide-[#E3DCCB] lg:col-span-8">
              {WON_PROFILE.education.map((edu) => (
                <div
                  key={`${edu.school}-${edu.degree}`}
                  className="flex flex-col gap-1 py-5 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                >
                  <div>
                    <h3 className="font-serif text-xl font-medium text-[#1B1A17]">
                      {edu.school}
                    </h3>
                    <p className="mt-1 text-sm text-[#666159]">{edu.degree}</p>
                  </div>
                  <span className="text-xs text-[#8C857B] whitespace-nowrap shrink-0 tabular-nums">
                    {edu.period}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E3DCCB] bg-[#F4EFE3]/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-xs text-[#666159] sm:flex-row sm:items-center sm:justify-between lg:px-10">
          <div>
            Rayquaza · Voice Assistant for {WON_PROFILE.fullName}
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a
              href={`mailto:${WON_PROFILE.email}`}
              className="hover:text-[#1B1A17] hover:underline underline-offset-4 transition-colors"
            >
              {WON_PROFILE.email}
            </a>
            <a
              href={WON_PROFILE.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1B1A17] hover:underline underline-offset-4 transition-colors"
            >
              LinkedIn
            </a>
            <a
              href={WON_PROFILE.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1B1A17] hover:underline underline-offset-4 transition-colors"
            >
              Original CV (PDF)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
