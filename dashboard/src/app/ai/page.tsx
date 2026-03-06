"use client";

import { useState, useRef, useEffect } from "react";
import { BrainCircuit, Send, Bot, User, Mic, MicOff, Volume2, VolumeX, Globe, Zap } from "lucide-react";

interface ChatMessage { role: "user" | "ai"; text: string; fromLLM?: boolean; lang?: string; }

type Language = "en" | "ta";

const LANG_CONFIG: Record<Language, { label: string; placeholder: string; systemPrompt: string; greeting: string; voiceLang: string }> = {
    en: {
        label: "English",
        placeholder: "Ask NeerLLM: 'Why is Zone 5 losing pressure?' or 'What's the pump RUL?'",
        systemPrompt: "",
        greeting: "I am NeerLLM — NeerAI's proprietary water intelligence model, fine-tuned on 50,000+ water infrastructure documents and 2.4M+ sensor anomaly sequences. Ask me about flow rates, pressure anomalies, pump health, water quality, or irrigation.",
        voiceLang: "en-US",
    },
    ta: {
        label: "தமிழ்",
        placeholder: "நீர்LLM-யிடம் கேளுங்கள்: 'மண்டலம் 5-ல் ஏன் அழுத்தம் குறைகிறது?'",
        systemPrompt: "IMPORTANT: You MUST respond in Tamil (தமிழ்) language only. Use Tamil script for the entire response. Keep technical terms in English within Tamil text if needed.",
        greeting: "நான் நீர்LLM — நீர்AI-ன் நீர் நுண்ணறிவு மாதிரி. நீர் விநியோக வலையமைப்பு, கசிவு கண்டறிதல், நீர் தரம் (IS 10500/WHO), பம்ப் ஆரோக்கியம் மற்றும் பாசன திட்டமிடல் பற்றி என்னிடம் கேளுங்கள்.",
        voiceLang: "ta-IN",
    },
};

export default function AIChatPage() {
    const [lang, setLang] = useState<Language>("en");
    const [messages, setMessages] = useState<ChatMessage[]>([
        { role: "ai", text: LANG_CONFIG.en.greeting, fromLLM: false, lang: "en" },
    ]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [isListening, setIsListening] = useState(false);
    const [ttsEnabled, setTtsEnabled] = useState(true);
    const recognitionRef = useRef<any>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Auto-scroll to bottom
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, loading]);

    // Switch language
    const switchLang = (newLang: Language) => {
        setLang(newLang);
        setMessages(prev => [...prev, { role: "ai", text: LANG_CONFIG[newLang].greeting, fromLLM: false, lang: newLang }]);
    };

    // Voice-to-text (Speech Recognition)
    const toggleListening = () => {
        if (isListening) {
            recognitionRef.current?.stop();
            setIsListening(false);
            return;
        }

        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert("Speech recognition not supported in this browser. Use Chrome.");
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.lang = LANG_CONFIG[lang].voiceLang;
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event: any) => {
            const transcript = event.results[0][0].transcript;
            setInput(transcript);
            setIsListening(false);
        };

        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);

        recognition.start();
        recognitionRef.current = recognition;
        setIsListening(true);
    };

    // Text-to-speech (reply reading)
    const speakText = (text: string, language: string) => {
        if (!ttsEnabled) return;
        const synth = window.speechSynthesis;
        synth.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = language === "ta" ? "ta-IN" : "en-US";
        utterance.rate = 0.9;
        utterance.pitch = 1.0;
        synth.speak(utterance);
    };

    const sendMessage = async (overrideText?: string) => {
        const userMsg = (overrideText || input).trim();
        if (!userMsg || loading) return;
        setInput(""); setLoading(true);
        setMessages(prev => [...prev, { role: "user", text: userMsg, lang }]);

        try {
            const systemAppend = LANG_CONFIG[lang].systemPrompt;
            const finalMessage = systemAppend ? `${systemAppend}\n\nUser question: ${userMsg}` : userMsg;

            const res = await fetch("http://localhost:3001/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: finalMessage }),
            });
            const data = await res.json();
            setMessages(prev => [...prev, { role: "ai", text: data.reply, fromLLM: data.fromLLM, lang }]);

            // Auto-speak AI response
            if (ttsEnabled) speakText(data.reply, lang);
        } catch {
            setMessages(prev => [...prev, { role: "ai", text: "Connection to NeerAI backend failed. Ensure backend is running on port 3001.", fromLLM: false, lang }]);
        }
        setLoading(false);
    };

    return (
        <>
            <header className="header">
                <h1 className="header-title">NeerLLM — Water Intelligence Chat</h1>
                <div className="header-status">
                    {/* Language Switcher */}
                    <div style={{ display: "flex", gap: "0.25rem", backgroundColor: "var(--bg-card)", borderRadius: "0.5rem", padding: "0.15rem" }}>
                        {(Object.entries(LANG_CONFIG) as [Language, typeof LANG_CONFIG.en][]).map(([key, cfg]) => (
                            <button key={key} onClick={() => switchLang(key)}
                                style={{
                                    padding: "0.3rem 0.6rem", borderRadius: "0.35rem", border: "none", cursor: "pointer",
                                    fontSize: "0.75rem", fontWeight: 700, fontFamily: "inherit",
                                    backgroundColor: lang === key ? "var(--accent-blue)" : "transparent",
                                    color: lang === key ? "white" : "var(--text-muted)",
                                    transition: "all 0.15s",
                                }}>
                                {cfg.label}
                            </button>
                        ))}
                    </div>

                    {/* TTS Toggle */}
                    <button onClick={() => { setTtsEnabled(!ttsEnabled); window.speechSynthesis.cancel(); }}
                        style={{
                            background: "none", border: "1px solid var(--border-color)", borderRadius: "0.35rem",
                            padding: "0.3rem 0.5rem", cursor: "pointer", display: "flex", alignItems: "center", gap: "0.3rem",
                            color: ttsEnabled ? "var(--accent-green)" : "var(--text-muted)", fontSize: "0.72rem", fontWeight: 600,
                        }}>
                        {ttsEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                        {ttsEnabled ? "Voice On" : "Voice Off"}
                    </button>
                </div>
            </header>

            <div className="chat-container">
                <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
                    <div className="chat-messages">
                        {messages.map((msg, i) => (
                            <div key={i} style={{ display: "flex", gap: "0.85rem", alignItems: "flex-start", flexDirection: msg.role === "user" ? "row-reverse" : "row" }}>
                                <div className="chat-avatar" style={{
                                    background: msg.role === "ai" ? "linear-gradient(135deg, var(--accent-blue), var(--accent-purple))" : "var(--bg-card-hover)",
                                    color: msg.role === "ai" ? "white" : "var(--text-primary)",
                                }}>
                                    {msg.role === "ai" ? <Bot size={16} /> : <User size={16} />}
                                </div>
                                <div>
                                    <div className={`chat-bubble ${msg.role}`}>{msg.text}</div>
                                    {msg.role === "ai" && (
                                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "0.25rem", paddingLeft: "0.25rem" }}>
                                            <span style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>
                                                {msg.fromLLM ? <><BrainCircuit size={10} style={{ display: "inline", verticalAlign: "middle" }} /> NeerLLM (On-Premise)</> : <><Zap size={10} style={{ display: "inline", verticalAlign: "middle" }} /> Keyword Engine</>}
                                            </span>
                                            {msg.lang === "ta" && <span style={{ fontSize: "0.6rem", padding: "0.05rem 0.3rem", borderRadius: "0.15rem", backgroundColor: "rgba(99,102,241,0.15)", color: "var(--accent-indigo)", fontWeight: 600 }}>தமிழ்</span>}
                                            <button onClick={() => speakText(msg.text, msg.lang || "en")}
                                                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: "0.1rem" }}>
                                                <Volume2 size={12} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                        {loading && (
                            <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
                                <div className="chat-avatar" style={{ background: "linear-gradient(135deg, var(--accent-blue), var(--accent-purple))", color: "white" }}>
                                    <BrainCircuit size={16} />
                                </div>
                                <div className="chat-bubble ai" style={{ color: "var(--text-muted)" }}>
                                    {lang === "ta" ? "தொலைநிலைத் தரவை பகுப்பாய்வு செய்கிறது..." : "Analyzing telemetry data..."}
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    <div className="chat-input-bar">
                        {/* Mic Button */}
                        <button onClick={toggleListening}
                            style={{
                                width: 42, height: 42, borderRadius: "50%", border: "none", cursor: "pointer",
                                display: "flex", alignItems: "center", justifyContent: "center",
                                backgroundColor: isListening ? "var(--accent-red)" : "var(--bg-primary)",
                                color: isListening ? "white" : "var(--text-muted)",
                                animation: isListening ? "pulse 1s infinite" : "none",
                                transition: "all 0.15s", flexShrink: 0,
                            }}>
                            {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                        </button>

                        <input
                            value={input}
                            onChange={e => setInput(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && sendMessage()}
                            placeholder={LANG_CONFIG[lang].placeholder}
                            className="chat-input"
                        />
                        <button onClick={() => sendMessage()} className="btn btn-primary" style={{ width: "auto" }}>
                            <Send size={16} /> {lang === "ta" ? "அனுப்பு" : "Send"}
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}

