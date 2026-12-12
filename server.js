const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.get(['/', '/index.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/game.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'game.js'));
});

app.use('/fonts', express.static(path.join(__dirname, 'fonts')));
for (const f of ['manifest.webmanifest', 'icon-192.png', 'icon-512.png']) {
  app.get('/' + f, (req, res) => res.sendFile(path.join(__dirname, f)));
}

app.get('/favicon.ico', (req, res) => {
  res.status(204).end();
});

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
