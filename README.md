SkillSwap – Chat, Notes & Focus App
SkillSwap is a simple full-stack productivity web app that lets you chat in real time, manage your own notes, and use a Pomodoro-style focus timer for work sessions – all with your login and profile, saved in the cloud. Everything is built with Node.js, MongoDB, and beginner-friendly HTML/CSS/JS.

Features
💬 Realtime 1-on-1 chatting: Message any user by searching their username or ID. Messages persist (never lost after logout).

📝 Notes App: Take, edit, and delete personal notes – saved in the backend for access anywhere.

⏳ Focus Timer: Use a Pomodoro-inspired timer to boost your productivity. Start, pause, and reset focus/break sessions.

👤 User profiles: Set username/skills/avatar; view unique ID.

🔐 Secure authentication: JWT-based login, email OTP for password reset.

🖼️ File/image sharing in chat

All features work together in a single, easy dashboard.

Tech Stack
Frontend: HTML, CSS, JavaScript (vanilla)
Backend: Node.js (Express), WebSocket, MongoDB (Mongoose)
Authentication: JWT
Extras: Nodemailer (email), Twilio/SMS (optional)


Quickstart
1. Clone the project
bash
git clone <your-repo-link>
cd <repo-folder>


2. Install backend dependencies
bash
npm install


3. Create .env file
text
PORT=5000
MONGO_URI=your-mongodb-connection-string
JWT_SECRET=your-strong-secret
EMAIL_USER=your.email@gmail.com
EMAIL_PASS=your-gmail-app-password
# Twilio is optional, for SMS OTP:
# TWILIO_ACCOUNT_SID=...
# TWILIO_AUTH_TOKEN=...
# TWILIO_PHONE_NUMBER=...

4. Start the server
bash
node server.js
Browse to http://localhost:5000 and open messages.html or index.html.

5.How to use
Chat: Search any user by ID or username, start chatting, and view past conversations any time.
Notes: Create, view, edit, and delete notes (notes are always restored after login).
Focus Timer: Stay productive with built-in Pomodoro timer (start/stop, session/break).
Navigation: All features are just one click away in your personal dashboard.

6.Project Structure
text
backend/
  server.js
  .env
frontend/
  messages.html   # chat list/search
  chat.html       # 1-1 chat window
  notes.html      # personal notes
  timer.html      # focus timer
  (profile, avatars etc.)

License
MIT (for learning/demo use).
Feel free to fork and build on this project!

