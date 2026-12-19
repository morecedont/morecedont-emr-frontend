#!/bin/bash
# Hook: responsive-check
# Triggers after Claude writes any .tsx or .jsx file under src/
# Checks that the file follows mobile-first responsive rules

FILE=$1

# Only run on component and page files
if [[ ! "$FILE" =~ \.(tsx|jsx)$ ]]; then
  exit 0
fi

ERRORS=()
WARNINGS=()

# Las reglas miran el código, no los comentarios: se sacan las líneas que son solo
# comentario (//, /* … */, * de un bloque y {/* … */} de JSX).
CODE=$(grep -vE '^[[:space:]]*(//|/\*|\*|\{/\*)' "$FILE")
has() { printf '%s\n' "$CODE" | grep -qE "$1"; }

AUDIT_DS="$(dirname "$0")/../../scripts/audit-ds/audit.mjs"
USE_AUDIT=0
if [ -f "$AUDIT_DS" ] && command -v node >/dev/null 2>&1; then USE_AUDIT=1; fi

# Rule 1 — No fixed pixel widths on layout elements (w-[Npx] on divs/sections).
# max-w-[Npx] y min-w-[Npx] no cuentan: son los que recomienda el propio mensaje.
if has 'className="([^"]*[ :])?w-\[[0-9]+px\]'; then
  ERRORS+=("❌ Fixed pixel width found (w-[Npx]). Use w-full, max-w-*, or Tailwind fractional widths.")
fi

# Rule 2 — Inputs must have text-base to prevent iOS zoom.
# Con node se lee cada <input>/<textarea> entero (el className suele ir en otra línea);
# sin node queda la búsqueda por línea de antes.
if [ "$USE_AUDIT" = 1 ]; then
  NO_TEXT_BASE=$(node "$AUDIT_DS" --inputs-without-text-base "$FILE" 2>/dev/null)
  if [ -n "$NO_TEXT_BASE" ]; then
    ERRORS+=("❌ Input found without text-base class (líneas $NO_TEXT_BASE). Add text-base to prevent iOS zoom on focus.")
  fi
elif has '<input'; then
  if ! has '<input[^>]*text-base'; then
    ERRORS+=("❌ Input found without text-base class. Add text-base to prevent iOS zoom on focus.")
  fi
fi

# Rule 3 — Buttons must have minimum h-11 for touch targets
if has '<button'; then
  if ! has 'h-11|h-12|h-14'; then
    WARNINGS+=("⚠️  Button found without h-11 minimum. Ensure touch targets are at least 44px.")
  fi
fi

# Rule 4 — No inline styles
if has 'style=\{'; then
  ERRORS+=("❌ Inline style found. Use Tailwind classes only — no style={{}} props.")
fi

# Rule 5 — Images must use next/image
if has '<img '; then
  ERRORS+=("❌ Native <img> tag found. Use next/image instead.")
fi

# Rule 6 — Grid must start mobile-first (grid-cols-1 before sm/md/lg variants)
if has 'grid-cols-[2-9]'; then
  if ! has 'grid-cols-1'; then
    WARNINGS+=("⚠️  Grid starts at 2+ columns with no grid-cols-1 base. Grids must start mobile-first.")
  fi
fi

# Rule 7 — No hardcoded hex colors
if has 'text-\[#|bg-\[#|border-\[#'; then
  ERRORS+=("❌ Hardcoded hex color found (e.g. bg-[#4C6FFF]). Use design system classes from DESIGN.md.")
fi

# Rule 8 — Design system (solo avisos): paleta de Tailwind, valores arbitrarios,
# escala de texto, radios, botones, inputs, badges y tarjetas armados a mano.
# Mismas reglas que `npm run audit:ds` (scripts/audit-ds/audit.mjs). No bloquea.
if [ "$USE_AUDIT" = 1 ]; then
  while IFS= read -r line; do
    [ -n "$line" ] && WARNINGS+=("$line")
  done < <(node "$AUDIT_DS" --check "$FILE" 2>/dev/null)
fi

# Output results
if [ ${#ERRORS[@]} -gt 0 ] || [ ${#WARNINGS[@]} -gt 0 ]; then
  echo ""
  echo "🔍 Responsive check: $FILE"
  echo "─────────────────────────────────────"

  for error in "${ERRORS[@]}"; do
    echo "$error"
  done

  for warning in "${WARNINGS[@]}"; do
    echo "$warning"
  done

  echo "─────────────────────────────────────"
  echo "📖 See RESPONSIVE.md for full guidelines."
  echo ""
fi

# Exit 1 if there are errors (not warnings) to block the action
if [ ${#ERRORS[@]} -gt 0 ]; then
  exit 1
fi

exit 0
