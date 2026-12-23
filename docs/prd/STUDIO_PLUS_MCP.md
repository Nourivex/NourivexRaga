# Studio Plus + MCP

## Tujuan
UI lebih kuat, dan agen AI bisa mengoperasikan Raga lewat MCP.

## Arsitektur
agen -> POST /mcp (Streamable HTTP) atau stdio -> mcp/server.mjs -> SSE -> web/bridge.js
-> web/agent_commands.js -> aplikasi -> POST /bridge/result

- Tanpa dependency npm. Server hanya bind 127.0.0.1.
- Token acak di build/mcp-token, wajib untuk /mcp dan /bridge. Host dan Origin diperiksa.
- Halaman terbaru yang tersambung menjadi target perintah.
- Perubahan dari agen masuk riwayat Undo.
- Karakter usia anak selalu berpakaian (aturan di clothing_rules.js).

## UI
Pengaturan (MCP, tampilan), pencarian kontrol, acak, karakter tersimpan, foto PNG, pintasan.
