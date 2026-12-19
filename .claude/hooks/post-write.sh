#!/bin/bash
# Entrada de los hooks PostToolUse (Write|Edit).
# Claude Code manda JSON por stdin: { "tool_name": "Write"|"Edit", "tool_input": { "file_path": "..." } }
#
# Para que Claude lea el resultado, sale con exit 0 y un JSON por stdout:
#   - con errores: {"decision":"block","reason":...}, que Claude tiene que corregir;
#   - solo avisos: hookSpecificOutput.additionalContext, que Claude lee sin que bloquee.
# Un exit 1 con texto en stdout no le llega a Claude: solo lo ve la persona en el log.

INPUT=$(cat)

# jq si está; si no, node (que el repo ya necesita).
if command -v jq >/dev/null 2>&1; then
  FILE=$(printf '%s' "$INPUT" | jq -r '.tool_input.file_path // empty')
else
  FILE=$(printf '%s' "$INPUT" | node -e 'let s="";process.stdin.on("data",(d)=>(s+=d)).on("end",()=>{try{process.stdout.write(JSON.parse(s).tool_input?.file_path??"")}catch{}})')
fi

if [ -z "$FILE" ]; then
  exit 0
fi

OUTPUT=$(bash "$(dirname "$0")/responsive-check.sh" "$FILE")
STATUS=$?

if [ -z "$OUTPUT" ]; then
  exit 0
fi

HOOK_OUTPUT="$OUTPUT" HOOK_STATUS="$STATUS" node -e '
const msg = process.env.HOOK_OUTPUT
const blocked = process.env.HOOK_STATUS !== "0"
const note = "\nRevisa todo el archivo, no solo tu cambio: si el problema ya estaba antes, no lo arregles en esta tarea, anótalo como deuda."
process.stdout.write(JSON.stringify(blocked
  ? { decision: "block", reason: msg + note }
  : { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: msg + note } }))
'
exit 0
