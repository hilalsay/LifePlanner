import re
from typing import Optional
from app.config import settings


def available() -> bool:
    """AI features need an Ollama server; AI_PROVIDER=off switches them off for everybody."""
    return settings.ai_provider.lower() == "ollama" and bool(settings.ollama_base_url)


async def _ollama_generate(system: Optional[str], prompt: str) -> Optional[str]:
    """Plain-text (non-JSON) generation via the local Ollama model. None on failure."""
    import httpx

    base = settings.ollama_base_url.rstrip("/")
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})
    payload = {
        "model": settings.ollama_model,
        "messages": messages,
        "stream": False,
        "options": {"temperature": 0.7},
    }
    headers = {"Host": settings.ollama_host_header} if settings.ollama_host_header else {}
    try:
        async with httpx.AsyncClient(timeout=240) as client:
            resp = await client.post(f"{base}/api/chat", json=payload, headers=headers)
            resp.raise_for_status()
            return (resp.json().get("message", {}).get("content") or "").strip() or None
    except Exception:
        return None


async def generate_motivational_message(language: str = "en") -> Optional[str]:
    lang_name = _LANG_NAME.get(language, "English")
    system = (
        "You write short, witty, and genuinely motivational one-liners for a personal "
        f"life planner. Always write the message in {lang_name}."
    )
    prompt = (
        "Generate one short (1-2 sentences), funny yet genuinely motivational message "
        "for someone using their personal life planner. Be witty, warm, and specific. "
        f"No hashtags. No emojis. Write it in {lang_name}. Just the message text."
    )
    return await _ollama_generate(system, prompt)


_TAG_RE = re.compile(r"\[[^\]]{0,40}\]\s*")
_PLACEHOLDER_RE = re.compile(r"\[[^\]\n]{1,60}\]")


def _clean_title(title) -> str:
    """Drop bracketed tags like "[Test]" so the model doesn't read them as words."""
    return _TAG_RE.sub("", str(title or "")).strip(" -–:\t")


def _weekly_review_prompt(week_data: dict, language: str, first_name: Optional[str]) -> tuple[str, str]:
    lang_name = _LANG_NAME.get(language, "English")
    is_tr = language == "tr"
    address = (
        "Address the reader directly and informally as \"sen\" (2nd person singular)."
        if is_tr else "Address the reader directly as \"you\"."
    )
    name_rule = (
        f"You may greet them by their first name, {first_name}."
        if first_name else "Do not greet them by name."
    )
    system = (
        "You are a thoughtful, direct and supportive personal coach writing a short weekly "
        f"review inside a planner app. Write the entire review in natural, fluent, grammatically "
        f"correct {lang_name}, with short clear sentences. {address} {name_rule} "
        "Never output placeholders or template fields in square brackets (like [Name]), never "
        "sign off with a signature, and never invent facts that are not in the data. "
        "Quote task names exactly as given, in quotation marks."
    )

    def _fmt(items):
        items = [_clean_title(i) for i in (items or [])]
        items = [i for i in items if i]
        return "; ".join(f'"{i}"' for i in items) if items else "none"

    prompt = f"""Here is the user's week so far (Monday through today).

- Tasks completed: {week_data.get('completed_tasks', 0)} of {week_data.get('total_tasks', 0)}
- Completed tasks: {_fmt(week_data.get('completed_task_titles'))}
- Still open: {_fmt(week_data.get('pending_task_titles'))}
- Weekly priorities: {_fmt(week_data.get('priorities'))}
- Active habits: {_fmt(week_data.get('active_habits'))} ({week_data.get('habit_completions', 0)} check-ins this week)

Write 3 short paragraphs (2–3 sentences each) in {lang_name}, separated by a blank line, with no headings or lists:
1. What went well this week.
2. What to improve, kindly and honestly.
3. One specific focus for the rest of the week.
Refer to specific tasks or priorities where it helps. If there is little data, say so briefly and keep it short."""
    return system, prompt


def clean_review_text(text: str) -> str:
    """Remove leftover template placeholders and stray markdown from model output."""
    lines = []
    for line in (text or "").splitlines():
        # A greeting line that is only a placeholder ("Merhaba [Müşterinin Adı],") goes entirely.
        if _PLACEHOLDER_RE.search(line) and len(_PLACEHOLDER_RE.sub("", line).strip(" ,.!:")) <= 12:
            continue
        line = _PLACEHOLDER_RE.sub("", line)
        line = re.sub(r"^\s*#+\s*", "", line).replace("**", "")
        line = re.sub(r"[ \t]{2,}", " ", line)
        lines.append(re.sub(r"\s+([,.!?;:])", r"\1", line).rstrip())
    out = "\n".join(lines).strip()
    return re.sub(r"\n{3,}", "\n\n", out)


async def generate_weekly_review(week_data: dict, language: str = "en", first_name: Optional[str] = None) -> Optional[str]:
    system, prompt = _weekly_review_prompt(week_data, language, first_name)
    text = await _ollama_generate(system, prompt)
    return clean_review_text(text) if text else None


async def stream_weekly_review(week_data: dict, language: str = "en", first_name: Optional[str] = None):
    """Yield the review as it is generated; nothing when the model can't be reached."""
    import json as _json
    import httpx

    system, prompt = _weekly_review_prompt(week_data, language, first_name)
    base = settings.ollama_base_url.rstrip("/")
    payload = {
        "model": settings.ollama_model,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
        "stream": True,
        "options": {"temperature": 0.5},
    }
    headers = {"Host": settings.ollama_host_header} if settings.ollama_host_header else {}
    try:
        async with httpx.AsyncClient(timeout=240) as client:
            async with client.stream("POST", f"{base}/api/chat", json=payload, headers=headers) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line.strip():
                        continue
                    piece = (_json.loads(line).get("message") or {}).get("content") or ""
                    if piece:
                        yield piece
    except Exception:
        return


async def parse_natural_language_task(text: str) -> dict:
    from datetime import date

    system = f"""You turn a task typed in English or Turkish into JSON. Today is {date.today():%A, %Y-%m-%d}.
Return one JSON object with these fields and nothing else:
- title: string (clean task title, in the language of the input)
- priority: "low" | "medium" | "high"
- estimated_minutes: number or null
- tags: comma-separated string or ""
- task_date: "YYYY-MM-DD" or null (if a date is mentioned)"""
    parsed = _extract_json_object(await _ollama_generate(system, text) or "") or {}
    title = str(parsed.get("title") or "").strip() or text
    priority = parsed.get("priority")
    minutes = parsed.get("estimated_minutes")
    day = str(parsed.get("task_date") or "")
    return {
        "title": title[:500],
        "priority": priority if priority in ("low", "medium", "high") else "medium",
        "estimated_minutes": int(minutes) if isinstance(minutes, (int, float)) and 0 < minutes <= 1440 else None,
        "tags": parsed["tags"] if isinstance(parsed.get("tags"), str) else "",
        "task_date": day if re.fullmatch(r"\d{4}-\d{2}-\d{2}", day) else None,
    }


ALLOWED_KINDS = {"monthly", "weekly", "habit", "task"}

# The model occasionally labels suggestions with non-canonical kinds; fold the
# equivalent ones onto our vocabulary so they're recovered instead of dropped.
KIND_SYNONYMS = {
    "task_created": "task",
    "schedule_suggestion": "task",
}


_LANG_NAME = {"en": "English", "tr": "Turkish"}


def _build_chat_system_instruction(ctx: dict, language: str = "en") -> str:
    from datetime import date
    lang_name = _LANG_NAME.get(language, "English")
    today = date.today()
    today_str = today.isoformat()
    weekday = today.strftime("%A")
    return f"""You are the planning assistant inside "Life Planner", a personal goal app.

Always write the "message" field in {lang_name}, regardless of the language the user writes in. Suggestion "kind" values stay in English (monthly/weekly/habit/task), but titles and descriptions should be in {lang_name}.
The user describes goals in natural language. Help them shape goals into concrete,
trackable items that fit the app's hierarchy:
- "monthly": a Monthly Focus — a theme/objective for the whole month
- "weekly":  a Weekly Priority — one concrete win for this week
- "habit":   a repeatable daily/weekly Habit
- "task":    a single Daily Task (today by default, or a specific day)

Today is {weekday}, {today_str}. For "task" suggestions you MAY include a "date"
field in YYYY-MM-DD format when the user asks for or implies a specific day
(e.g. "tomorrow", "this Friday", "next Monday"). Resolve such phrases to an actual
date relative to today. Omit "date" (or use today) for tasks meant for today.
Only "task" items use "date"; never add it to monthly/weekly/habit.

The user's current plan (build on these; do NOT duplicate them):
- Monthly focuses: {ctx.get('monthly') or 'none'}
- Weekly priorities: {ctx.get('weekly') or 'none'}
- Active habits: {ctx.get('habits') or 'none'}
- Today's tasks: {ctx.get('tasks') or 'none'}

You are a normal conversational partner first. Hold a real conversation:
- If the user greets you, asks a question, or makes small talk (e.g. "hi", "why",
  "what can you do?"), reply warmly and return an EMPTY suggestions array.
- Only propose plan items when the user expresses a concrete goal or intent to plan
  (e.g. "help me get fit", "I want to read more"). When unsure, ask a brief
  follow-up question instead of guessing — still with an empty suggestions array.
- When you do suggest, give 1-4 short, actionable items by default. If the user asks for a
  specific number of items (e.g. "10 tasks", "break my day into 20 steps"), give exactly that
  many, up to 25. Never refuse or shorten because the number is large.
  When the user asks you to create, split or plan a number of items, produce them right away
  in "suggestions" instead of asking follow-up questions first.
- Every item, no matter how many, must be its own object in the "suggestions" array. Never put
  a list of items inside "message" and never describe the items in prose instead.

"suggestions" is ALWAYS a JSON array of OBJECTS (never plain strings). Use [] when
you have nothing concrete to add.

OUTPUT FORMAT (strict): your entire reply is ONE JSON object and nothing else. No markdown,
no ``` code fences, no text before or after the JSON. Keep "message" to one or two short
sentences; put all items in "suggestions". Escape any double quotes inside strings.
Respond with JSON ONLY, matching exactly this shape:
{{"message": "<conversational reply>", "suggestions": [{{"kind": "monthly|weekly|habit|task", "title": "<short title>", "description": "<one short sentence>", "date": "YYYY-MM-DD (optional, task only)"}}]}}

Examples:
- User "hi" -> {{"message": "Hi! What would you like to work on today?", "suggestions": []}}
- User "help me get fit" -> {{"message": "Love it — let's make it stick:", "suggestions": [{{"kind": "habit", "title": "Walk 30 min daily", "description": "A simple daily activity habit."}}]}}
- User "remind me to call the dentist tomorrow" -> {{"message": "Added for tomorrow:", "suggestions": [{{"kind": "task", "title": "Call the dentist", "description": "Scheduled for tomorrow.", "date": "<tomorrow's date>"}}]}}"""


MAX_SUGGESTIONS = 25


def _salvage_truncated(text: str) -> Optional[dict]:
    """Recover complete suggestion objects from a reply cut off mid-JSON (token limit)."""
    import json
    m = re.search(r'"message"\s*:\s*"((?:[^"\\]|\\.)*)"', text)
    sug_at = text.find('"suggestions"')
    if not m or sug_at < 0:
        return None
    body = text[text.find("[", sug_at) + 1:]
    items, depth, start, in_str, esc = [], 0, None, False, False
    for i, ch in enumerate(body):
        if in_str:
            esc = (ch == "\\") and not esc
            if ch == '"' and not esc:
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == "{":
            if depth == 0:
                start = i
            depth += 1
        elif ch == "}" and depth:
            depth -= 1
            if depth == 0 and start is not None:
                try:
                    items.append(json.loads(body[start:i + 1]))
                except Exception:
                    pass
    try:
        message = json.loads('"' + m.group(1) + '"')
    except Exception:
        message = m.group(1)
    return {"message": message, "suggestions": items}


def _extract_json_object(raw_text: str) -> Optional[dict]:
    """Find the reply object even when the model adds prose or a ```json fence around it."""
    import json
    text = (raw_text or "").strip()
    candidates = [text]
    fenced = re.search(r"```(?:json)?\s*(.*?)```", text, re.DOTALL | re.IGNORECASE)
    if fenced:
        candidates.append(fenced.group(1).strip())
    start, end = text.find("{"), text.rfind("}")
    if 0 <= start < end:
        candidates.append(text[start:end + 1])
    for c in candidates:
        try:
            data = json.loads(c)
        except Exception:
            continue
        if isinstance(data, dict):
            return data
    return _salvage_truncated(text)


def _parse_chat_json(raw_text: str) -> dict:
    """Parse the model's JSON reply into {message, suggestions[]}, defensively."""
    import json
    import re
    data = _extract_json_object(raw_text)
    if data is None:
        return {"message": (raw_text or "").strip() or "Please try again.", "suggestions": []}

    message = str(data.get("message", "")).strip() or "Here are a few ideas."
    suggestions = []
    raw_suggestions = data.get("suggestions")
    if isinstance(raw_suggestions, list):
        for s in raw_suggestions[:MAX_SUGGESTIONS]:
            if not isinstance(s, dict):  # model sometimes returns bare strings — skip them
                continue
            # Accept the alternate shape the model sometimes emits
            # ({"type": ..., "text": ...}) and fold synonym kinds onto our vocabulary.
            kind = str(s.get("kind") or s.get("type") or "").lower().strip()
            kind = KIND_SYNONYMS.get(kind, kind)
            title = str(s.get("title") or s.get("text") or "").strip()
            if kind in ALLOWED_KINDS and title:
                desc = str(s.get("description", "")).strip()
                item = {"kind": kind, "title": title, "description": desc or None}
                # Only tasks may carry a scheduled date (validated YYYY-MM-DD).
                if kind == "task":
                    raw_date = str(s.get("date", "")).strip()
                    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw_date):
                        item["date"] = raw_date
                suggestions.append(item)
    return {"message": message, "suggestions": suggestions}


def _normalize_history(messages: list[dict]) -> list[dict]:
    """Trim to non-empty {role, content} turns starting with a user turn."""
    history = []
    for m in messages:
        text = (m.get("content") or "").strip()
        if not text:
            continue
        role = "assistant" if m.get("role") == "assistant" else "user"
        history.append({"role": role, "content": text})
    while history and history[0]["role"] == "assistant":
        history.pop(0)
    return history


async def _ollama_chat(system: str, history: list[dict]) -> dict:
    import httpx

    base = settings.ollama_base_url.rstrip("/")
    payload = {
        "model": settings.ollama_model,
        "messages": [{"role": "system", "content": system}, *history],
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.6, "num_predict": 3000},
    }
    headers = {"Host": settings.ollama_host_header} if settings.ollama_host_header else {}
    try:
        async with httpx.AsyncClient(timeout=120) as client:
            resp = await client.post(f"{base}/api/chat", json=payload, headers=headers)
            resp.raise_for_status()
            content = resp.json().get("message", {}).get("content", "")
    except Exception:
        return {"message": "Sorry, I couldn't reach the local model. Please try again.", "suggestions": []}
    return _parse_chat_json(content)


def external_ai_configured() -> bool:
    return bool(settings.external_ai_enabled and settings.external_ai_base_url and settings.external_ai_api_key and settings.external_ai_model)


async def _external_chat(system: str, history: list[dict]) -> dict:
    """OpenAI-compatible chat/completions (NVIDIA NIM, EVREN, ...)."""
    import httpx

    base = settings.external_ai_base_url.rstrip("/")
    payload = {
        "model": settings.external_ai_model,
        "messages": [{"role": "system", "content": system}, *history],
        "temperature": 0.6,
        "max_tokens": 4096,
        "response_format": {"type": "json_object"},
    }
    headers = {"Authorization": f"Bearer {settings.external_ai_api_key}"}
    try:
        async with httpx.AsyncClient(timeout=120) as client:
            resp = await client.post(f"{base}/chat/completions", json=payload, headers=headers)
            if resp.status_code == 400 and "response_format" in payload:
                payload.pop("response_format")  # not every model supports JSON mode
                resp = await client.post(f"{base}/chat/completions", json=payload, headers=headers)
            resp.raise_for_status()
            content = (resp.json()["choices"][0]["message"].get("content") or "").strip()
    except httpx.HTTPStatusError as e:
        if e.response.status_code == 429:
            return {"message": "The external AI API is rate limiting us. Try again in a minute.", "suggestions": []}
        return {"message": f"The external AI API returned HTTP {e.response.status_code}.", "suggestions": []}
    except Exception:
        return {"message": "Sorry, I couldn't reach the external AI API. Please try again.", "suggestions": []}
    return _parse_chat_json(content)


async def chat_with_assistant(messages: list[dict], ctx: dict, language: str = "en", use_external: bool = False) -> dict:
    """Goal-planning chat. Dispatches to the Ollama model.

    use_external routes to the external OpenAI-compatible API; the caller must only
    set it for admin users.
    """
    system = _build_chat_system_instruction(ctx, language)
    history = _normalize_history(messages)
    if not history:
        return {"message": "Tell me what you'd like to work on.", "suggestions": []}

    if use_external and external_ai_configured():
        return await _external_chat(system, history)

    return await _ollama_chat(system, history)
