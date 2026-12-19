/* Contact page scripts — the menu is handled by common.js */
import { db, fs, isConfigured } from './firebase.js';

const form = document.getElementById('supportForm');
const message = document.getElementById('supportMessage');
const button = form.querySelector('[type="submit"]');

if (!isConfigured || !db) {
  message.textContent = 'Support is temporarily unavailable. Please try again later.';
  button.disabled = true;
} else {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    button.disabled = true;
    button.textContent = 'Sending…';
    message.textContent = '';
    const values = new FormData(form);
    const report = {
      subject: String(values.get('subject') || '').trim(),
      category: String(values.get('category') || '').trim(),
      description: String(values.get('description') || '').trim(),
      reporterName: String(values.get('reporterName') || '').trim(),
      reporterEmail: String(values.get('reporterEmail') || '').trim().toLowerCase(),
      houseId: String(values.get('houseId') || '').trim(),
      status: 'not_started',
      priority: 'normal',
      assignedTo: '',
      internalNotes: '',
      archived: false,
      spam: false,
      createdAt: fs.serverTimestamp(),
      updatedAt: fs.serverTimestamp()
    };
    try {
      const ref = await fs.addDoc(fs.collection(db, 'reports'), report);
      form.reset();
      message.textContent = `Thanks. Your report was sent to support. Reference: ${ref.id}`;
    } catch (error) {
      console.error('TAGBH: support report could not be sent.', error);
      message.textContent = 'We could not send your report. Please check your connection and try again.';
    } finally {
      button.disabled = false;
      button.textContent = 'Send to support';
    }
  });
}