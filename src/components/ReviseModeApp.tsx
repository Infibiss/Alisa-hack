"use client";

import {
  CalendarClock,
  Check,
  ChevronDown,
  FileAudio,
  FileText,
  Loader2,
  Menu,
  Mic,
  PanelLeftClose,
  Send,
  Square,
  Upload
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  COMMAND_PRESETS,
  buildAssessmentMessage,
  buildWeakSpotsSummary,
  buildWelcomeMessage,
  createChatMessage,
  detectVoiceCommand,
  pluralRu,
  type ChatMessage,
  type VoiceCommand
} from "@/lib/chat-ui";

type Topic = {
  id: number;
  name: string;
  summary: string;
  readiness: number;
  accuracy: number;
  depth: number;
  confidence: number;
  attempts: number;
};

type WeakSpot = {
  id: number;
  conceptName: string;
  note: string;
  failCount: number;
};

type Dashboard = {
  topics: Topic[];
  weakSpots: WeakSpot[];
  ledger: Array<Record<string, unknown>>;
  schedules: Array<{ id: number; scheduledFor: string; focus: string; status: string }>;
  questionCount: number;
};

type ActiveQuestion = {
  sessionId: number;
  question: {
    id: number;
    topicId: number;
    text: string;
    expectedAnswer: string;
    difficulty: string;
  };
};

type ExamAnswerResponse = {
  transcript: string;
  metrics: { accuracy: number; depth: number; confidence: number };
  readiness: number;
  feedback: string;
  followUp?: string | null;
  weakSpots?: string[];
};

export function ReviseModeApp() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [title, setTitle] = useState("Мой конспект");
  const [rawText, setRawText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<ActiveQuestion | null>(null);
  const [scheduleTime, setScheduleTime] = useState("");
  const [voiceAgreement, setVoiceAgreement] = useState(false);
  const [voiceSample, setVoiceSample] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const messageEndRef = useRef<HTMLDivElement | null>(null);
  const welcomeAddedRef = useRef(false);

  const averageReadiness = useMemo(() => {
    if (!dashboard?.topics.length) return 0;
    return Math.round(dashboard.topics.reduce((sum, topic) => sum + topic.readiness, 0) / dashboard.topics.length);
  }, [dashboard]);

  const addMessage = useCallback((message: ChatMessage) => {
    setMessages((current) => [...current, message]);
  }, []);

  const addSystemMessage = useCallback(
    (content: string) => {
      addMessage(createChatMessage({ role: "system", kind: "system", content }));
    },
    [addMessage]
  );

  async function refreshDashboard() {
    const response = await fetch("/api/dashboard", { cache: "no-store" });
    const nextDashboard = (await response.json()) as Dashboard;
    setDashboard(nextDashboard);
    return nextDashboard;
  }

  const speak = useCallback(async (text: string) => {
    const response = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    });
    if (!response.ok) return;
    const blob = await response.blob();
    await new Audio(URL.createObjectURL(blob)).play();
  }, []);

  const addAssistantMessage = useCallback(
    async (message: ChatMessage, voice = true) => {
      addMessage(message);
      if (voice) {
        await speak(message.content);
      }
    },
    [addMessage, speak]
  );

  useEffect(() => {
    refreshDashboard()
      .then((data) => {
        if (welcomeAddedRef.current) return;
        welcomeAddedRef.current = true;
        setMessages([
          buildWelcomeMessage({
            topicCount: data.topics.length,
            questionCount: data.questionCount,
            readiness: data.topics.length
              ? Math.round(data.topics.reduce((sum, topic) => sum + topic.readiness, 0) / data.topics.length)
              : 0
          })
        ]);
      })
      .catch((reason) => addSystemMessage(String(reason)));
  }, [addSystemMessage]);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  async function uploadMaterial() {
    setBusy(true);
    try {
      const formData = new FormData();
      formData.set("title", title);
      formData.set("text", rawText);
      if (file) formData.set("file", file);
      const response = await fetch("/api/upload", { method: "POST", body: formData });
      if (!response.ok) throw new Error(await response.text());
      const result = (await response.json()) as { topicCount: number; chunkCount: number; warning?: string | null };
      const nextDashboard = await refreshDashboard();
      setRawText("");
      setFile(null);
      await addAssistantMessage(
        createChatMessage({
          role: "assistant",
          kind: "summary",
          content: `Материал загружен. Вижу ${result.topicCount} ${pluralRu(result.topicCount, ["тему", "темы", "тем"])} и ${nextDashboard.questionCount} ${pluralRu(nextDashboard.questionCount, ["вопрос", "вопроса", "вопросов"])}. Можно сказать: “начать экзамен”.${
            result.warning ? "\n\nЧасть анализа выполнена локально: проверь настройки Yandex AI." : ""
          }`
        })
      );
    } catch (reason) {
      addSystemMessage(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function startExam() {
    setBusy(true);
    try {
      const response = await fetch("/api/exam/start", { method: "POST" });
      if (!response.ok) throw new Error(await response.text());
      const payload = (await response.json()) as ActiveQuestion;
      setActiveQuestion(payload);
      await addAssistantMessage(
        createChatMessage({
          role: "assistant",
          kind: "assistant_text",
          content: payload.question.text
        })
      );
    } catch (reason) {
      addSystemMessage(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function submitAnswer(audio: Blob) {
    if (!activeQuestion) return;
    setBusy(true);
    try {
      const formData = new FormData();
      formData.set("sessionId", String(activeQuestion.sessionId));
      formData.set("questionId", String(activeQuestion.question.id));
      formData.set("topicId", String(activeQuestion.question.topicId));
      formData.set("audio", audio, "answer.ogg");
      const response = await fetch("/api/exam/answer", { method: "POST", body: formData });
      if (!response.ok) throw new Error(await response.text());
      const result = (await response.json()) as ExamAnswerResponse;

      addMessage(
        createChatMessage({
          role: "user",
          kind: "user_voice",
          content: result.transcript || "Голосовой ответ распознан."
        })
      );

      const assessment = buildAssessmentMessage(result);
      await addAssistantMessage(assessment);
      await refreshDashboard();

      if (result.followUp) {
        setActiveQuestion({
          ...activeQuestion,
          question: {
            ...activeQuestion.question,
            text: result.followUp
          }
        });
      } else {
        setActiveQuestion(null);
      }
    } catch (reason) {
      addSystemMessage(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function transcribeCommand(audio: Blob) {
    setBusy(true);
    try {
      const formData = new FormData();
      formData.set("audio", audio, "command.ogg");
      const response = await fetch("/api/stt", { method: "POST", body: formData });
      if (!response.ok) throw new Error(await response.text());
      const { transcript } = (await response.json()) as { transcript: string };
      addMessage(createChatMessage({ role: "user", kind: "user_voice", content: transcript || "Голосовая команда" }));

      const command = detectVoiceCommand(transcript);
      if (command) {
        await runCommand(command);
      } else {
        await addAssistantMessage(
          createChatMessage({
            role: "assistant",
            kind: "assistant_text",
            content: "Не понял команду. Скажи “начать экзамен”, “проверь знания” или выбери действие слева."
          })
        );
      }
    } catch (reason) {
      addSystemMessage(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function handleAudio(audio: Blob) {
    if (activeQuestion) {
      await submitAnswer(audio);
    } else {
      await transcribeCommand(audio);
    }
  }

  async function toggleRecording() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/ogg;codecs=opus") ? "audio/ogg;codecs=opus" : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const audio = new Blob(chunksRef.current, { type: mimeType });
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        handleAudio(audio);
      };
      recorderRef.current = recorder;
      setRecording(true);
      recorder.start();
    } catch (reason) {
      addSystemMessage(`Не удалось включить микрофон: ${String(reason)}`);
    }
  }

  async function generateCheatSheet() {
    setBusy(true);
    try {
      const response = await fetch("/api/cheat-sheet", { method: "POST" });
      const text = await response.text();
      await addAssistantMessage(createChatMessage({ role: "assistant", kind: "summary", content: text }));
    } catch (reason) {
      addSystemMessage(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function scheduleRevision() {
    if (!scheduleTime) {
      addSystemMessage("Выбери дату и время в разделе “События”.");
      return;
    }
    setBusy(true);
    try {
      await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduledFor: scheduleTime, focus: "слабые места" })
      });
      await refreshDashboard();
      await addAssistantMessage(
        createChatMessage({
          role: "assistant",
          kind: "summary",
          content: `Повторение запланировано на ${scheduleTime}. В следующий раз начнем со слабых мест.`
        })
      );
    } catch (reason) {
      addSystemMessage(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function saveVoiceSample() {
    if (!voiceSample || !voiceAgreement) return;
    const formData = new FormData();
    formData.set("sample", voiceSample);
    formData.set("consentText", "Пользователь подтвердил согласие на использование загруженного образца голоса.");
    formData.set("label", "образец голоса");
    await fetch("/api/voice-sample", { method: "POST", body: formData });
    setVoiceSample(null);
    setVoiceAgreement(false);
    addSystemMessage("Образец и согласие сохранены. Синтез пока использует стандартный голос Yandex SpeechKit.");
  }

  async function runCommand(command: VoiceCommand) {
    if (command === "start_exam") {
      await startExam();
      return;
    }
    if (command === "weak_spots") {
      const data = await refreshDashboard();
      await addAssistantMessage(buildWeakSpotsSummary(data.weakSpots));
      return;
    }
    if (command === "cheat_sheet") {
      await generateCheatSheet();
      return;
    }
    await scheduleRevision();
  }

  return (
    <main className={`chat-app ${sidebarOpen ? "" : "sidebar-collapsed"}`}>
      <aside className={`side-panel ${sidebarOpen ? "open" : "closed"}`} aria-label="Настройки">
        <div className="side-head">
          <div>
            <div className="app-name">
              <span>Алиса</span>
              <span className="revise-badge">Revise</span>
            </div>
            <div className="app-subtitle">Режим проверки знаний</div>
          </div>
          <button className="icon-button" onClick={() => setSidebarOpen(false)} aria-label="Скрыть панель">
            <PanelLeftClose size={18} />
          </button>
        </div>

        <div className="readiness-pill">
          <span>{dashboard?.topics.length ?? 0} тем</span>
          <span>{dashboard?.questionCount ?? 0} вопросов</span>
          <strong>{averageReadiness}%</strong>
        </div>

        <details className="side-section" open>
          <summary>
            <span>Команды</span>
            <ChevronDown size={16} />
          </summary>
          <div className="preset-list">
            {COMMAND_PRESETS.map((preset) => (
              <button className="preset-button" key={preset.id} onClick={() => runCommand(preset.id)} disabled={busy}>
                <Send size={15} />
                {preset.label}
              </button>
            ))}
          </div>
        </details>

        <details className="side-section">
          <summary>
            <span>Материалы</span>
            <ChevronDown size={16} />
          </summary>
          <label className="field-label" htmlFor="title">
            Название
          </label>
          <input id="title" className="side-input" value={title} onChange={(event) => setTitle(event.target.value)} />
          <label className="field-label" htmlFor="material-text">
            Текст конспекта
          </label>
          <textarea
            id="material-text"
            className="side-textarea"
            value={rawText}
            onChange={(event) => setRawText(event.target.value)}
            placeholder="Можно вставить сырой текст лекции"
          />
          <label className="file-line" htmlFor="material-file">
            <Upload size={15} />
            <span>{file?.name ?? "PDF или изображение"}</span>
          </label>
          <input
            id="material-file"
            className="visually-hidden"
            type="file"
            accept=".pdf,image/*,text/plain"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <button className="side-action" onClick={uploadMaterial} disabled={busy || (!rawText.trim() && !file)}>
            {busy ? <Loader2 size={15} /> : <Check size={15} />}
            Загрузить
          </button>
        </details>

        <details className="side-section">
          <summary>
            <span>Голос</span>
            <ChevronDown size={16} />
          </summary>
          <label className="file-line" htmlFor="voice-file">
            <FileAudio size={15} />
            <span>{voiceSample?.name ?? "Образец голоса"}</span>
          </label>
          <input
            id="voice-file"
            className="visually-hidden"
            type="file"
            accept="audio/*"
            onChange={(event) => setVoiceSample(event.target.files?.[0] ?? null)}
          />
          <label className="check-line" htmlFor="voice-agreement">
            <input
              id="voice-agreement"
              type="checkbox"
              checked={voiceAgreement}
              onChange={(event) => setVoiceAgreement(event.target.checked)}
            />
            <span>Подтверждаю право использовать этот образец голоса</span>
          </label>
          <button className="side-action" onClick={saveVoiceSample} disabled={!voiceSample || !voiceAgreement}>
            <FileText size={15} />
            Сохранить
          </button>
        </details>

        <details className="side-section">
          <summary>
            <span>События</span>
            <ChevronDown size={16} />
          </summary>
          <label className="field-label" htmlFor="revision-time">
            Время повтора
          </label>
          <input
            id="revision-time"
            className="side-input"
            type="datetime-local"
            value={scheduleTime}
            onChange={(event) => setScheduleTime(event.target.value)}
          />
          <button className="side-action" onClick={scheduleRevision} disabled={busy || !scheduleTime}>
            <CalendarClock size={15} />
            Запланировать
          </button>
        </details>
      </aside>

      <section className="chat-main">
        <header className="chat-header">
          {!sidebarOpen && (
            <button className="icon-button" onClick={() => setSidebarOpen(true)} aria-label="Показать панель">
              <Menu size={18} />
            </button>
          )}
          <div>
            <h1>Голосовой экзаменатор</h1>
            <p>{activeQuestion ? "Отвечай на вопрос голосом" : "Скажи команду или выбери действие слева"}</p>
          </div>
        </header>

        <div className="message-list" aria-live="polite">
          {messages.map((message) => (
            <article className={`message ${message.role} ${message.kind}`} key={message.id}>
              <div className="message-avatar">{message.role === "user" ? "Вы" : message.role === "system" ? "!" : "А"}</div>
              <div className="message-bubble">
                <div className="message-text">{message.content}</div>
              </div>
            </article>
          ))}
          <div ref={messageEndRef} />
        </div>

        <div className="voice-dock">
          <button
            className={`voice-button ${recording ? "recording" : ""}`}
            onClick={toggleRecording}
            disabled={busy && !recording}
            aria-label={recording ? "Остановить запись" : "Начать голосовой ввод"}
          >
            {busy && !recording ? <Loader2 size={26} /> : recording ? <Square size={28} /> : <Mic size={30} />}
          </button>
          <div className="voice-hint">
            {recording
              ? "Идет запись. Нажми еще раз, чтобы отправить."
              : activeQuestion
                ? "Нажми и ответь на вопрос"
                : "Нажми и скажи команду"}
          </div>
        </div>
      </section>
    </main>
  );
}
