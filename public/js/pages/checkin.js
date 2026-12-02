import { checkInTicket, listEvents } from '../api.js';
import { getUser } from '../session.js';
import { el, formatDate } from '../ui.js';

const message = document.querySelector('#checkin-message');
const form = document.querySelector('#checkin-form');
const eventSelect = document.querySelector('#checkin-event');
const ticketCode = document.querySelector('#ticket-code');
const cameraButton = document.querySelector('#start-camera');
const video = document.querySelector('#scanner-video');
let mediaStream;
let scanTimer;

function showMessage(text, type = 'error') {
  message.textContent = text;
  message.className = `notice ${type}`;
}

function stopCamera() {
  window.clearTimeout(scanTimer);
  if (mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop());
    mediaStream = undefined;
  }
  video.srcObject = null;
  video.hidden = true;
  cameraButton.disabled = false;
}

async function scanFrame(detector) {
  if (!mediaStream) return;
  try {
    const [code] = await detector.detect(video);
    if (code?.rawValue) {
      ticketCode.value = code.rawValue;
      stopCamera();
      ticketCode.focus();
      showMessage('Ticket code captured. Select Check in ticket to validate it.', 'success');
      return;
    }
    scanTimer = window.setTimeout(() => scanFrame(detector), 300);
  } catch (error) {
    stopCamera();
    showMessage(`Camera scan failed: ${error.message}`);
  }
}

cameraButton.addEventListener('click', async () => {
  if (typeof window.BarcodeDetector !== 'function' || !navigator.mediaDevices?.getUserMedia) {
    showMessage('Camera QR scanning is not supported in this browser. Paste the ticket code instead.');
    return;
  }
  cameraButton.disabled = true;
  try {
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
    });
    video.srcObject = mediaStream;
    video.hidden = false;
    await video.play();
    showMessage('Point the camera at the ticket QR code.', 'success');
    scanFrame(detector);
  } catch (error) {
    stopCamera();
    showMessage(`Could not start the camera: ${error.message}`);
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    const result = await checkInTicket({
      eventId: eventSelect.value,
      ticketToken: ticketCode.value.trim(),
    });
    showMessage(`Checked in ticket ${result.reference} at ${formatDate(result.checkedInAt)}.`, 'success');
    ticketCode.value = '';
  } catch (error) {
    showMessage(error.error?.message ?? error.message);
  } finally {
    submitButton.disabled = false;
  }
});

window.addEventListener('pagehide', stopCamera);

async function init() {
  const user = getUser();
  if (!user) {
    location.assign('/login.html?returnTo=%2Fcheckin.html');
    return;
  }
  if (user.role !== 'staff') {
    form.hidden = true;
    showMessage('Only staff accounts can check in tickets.');
    return;
  }

  try {
    const { events } = await listEvents();
    eventSelect.replaceChildren(
      el('option', { value: '' }, 'Choose an event'),
      ...events.map((event) => el(
        'option',
        { value: event.id },
        `${event.title} · ${formatDate(event.date)}`,
      )),
    );
    if (!events.length) showMessage('There are no published events to check in.');
  } catch (error) {
    showMessage(error.error?.message ?? error.message);
  }
}

init();
