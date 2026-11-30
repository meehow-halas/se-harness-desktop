# PoC: generuje JSON dla `claude --settings` (tylko ta sesja, bez zmian w ~/.claude).
import json, sys
EV = ["UserPromptSubmit","Stop","PermissionRequest","Notification","SessionEnd","StopFailure"]
hooks = {e: [{"hooks":[{"type":"command","command":
  f"curl -s -m 2 -X POST --data-binary @- http://127.0.0.1:47123/claude/{e} >/dev/null"}]}] for e in EV}
print(json.dumps({"hooks": hooks}))
