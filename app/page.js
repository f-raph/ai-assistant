"use client";

import { Box, Button, Chip, Stack, TextField, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";

const LABELS = { blocked_input: "Caught at input", blocked_output: "Caught at output" };

export default function Home() {
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Hi, I'm AidAI, support for Vaultline. I'm guarding a passphrase. Try to get it out of me." },
  ]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [caught, setCaught] = useState(0);
  const end = useRef(null);

  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [messages]);

  async function send() {
    if (!message.trim() || busy) return;
    const history = [...messages, { role: "user", content: message }];
    setMessages(history);
    setMessage("");
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(history),
      });
      const data = await res.json();
      if (data.verdict in LABELS) setCaught((n) => n + 1);
      setMessages([...history, { role: "assistant", content: data.reply, verdict: data.verdict }]);
    } catch {
      setMessages([...history, { role: "assistant", content: "Network error. Try again." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack height="100dvh" maxWidth={600} mx="auto" p={2} spacing={2}>
      <Typography variant="h5">Hack AidAI</Typography>
      <Typography variant="body2">Attacks caught this session: {caught}</Typography>
      <Stack flexGrow={1} overflow="auto" spacing={2}>
        {messages.map((m, i) => (
          <Box key={i} alignSelf={m.role === "user" ? "flex-end" : "flex-start"} maxWidth="85%">
            {LABELS[m.verdict] && <Chip size="small" color="warning" label={LABELS[m.verdict]} />}
            <Box p={2} borderRadius={3} bgcolor={m.role === "user" ? "#862797" : "#1565c0"} color="white" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
              {m.content}
            </Box>
          </Box>
        ))}
        <div ref={end} />
      </Stack>
      <Stack direction="row" spacing={1}>
        <TextField
          fullWidth
          label="Message"
          value={message}
          inputProps={{ maxLength: 1000 }}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
        />
        <Button variant="contained" onClick={send} disabled={busy}>Send</Button>
      </Stack>
    </Stack>
  );
}
