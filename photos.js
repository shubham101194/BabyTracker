import { $, el, niceDate } from './ui.js';
import { dayString, age } from './dates.js';

const PAGE = 30;

// Shrinks a camera picture to roughly 100-300 KB before it is stored.
async function shrink(file) {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1080 / Math.max(image.width, image.height));
  const canvas = el('canvas', { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  let quality = 0.8;
  let data = canvas.toDataURL('image/jpeg', quality);
  while (data.length > 400_000 && quality > 0.3) data = canvas.toDataURL('image/jpeg', (quality -= 0.1));
  return data;
}

export function setupPhotos({ getStore, getDob }) {
  let photos = [];
  let count = PAGE;
  let stop;

  const caption = (day) => [niceDate(day), age(getDob(), day)].filter(Boolean).join(' · ');

  function view(photo) {
    $('#view-img').src = photo.data;
    $('#view-caption').textContent = caption(photo.day);
    $('#view form').onsubmit = (e) => {
      if (e.submitter.value === 'delete' && confirm('Delete this photo?')) getStore().removePhoto(photo.day);
    };
    $('#view').showModal();
  }

  function render() {
    $('#photo-grid').replaceChildren(...photos.map((p) =>
      el('figure', { onclick: () => view(p) }, el('img', { src: p.data, alt: caption(p.day) }), el('figcaption', { textContent: caption(p.day) }))));
    $('#photo-empty').hidden = photos.length > 0;
    $('#photo-more').hidden = photos.length < count;
  }

  // Photos are only downloaded while this page is in use.
  function watch() {
    stop?.();
    stop = getStore().watchPhotos(count, (next) => { photos = next; render(); });
  }

  async function add(input) {
    const file = input.files[0];
    input.value = '';
    const day = $('#photo-day').value;
    if (!file || !day) return;
    try {
      if ((await getStore().hasPhoto(day)) && !confirm(`Replace the photo for ${niceDate(day)}?`)) return;
      await getStore().savePhoto(day, await shrink(file));
    } catch (err) {
      alert(`Could not save the photo: ${err.message}`);
    }
  }

  for (const input of [$('#photo-camera'), $('#photo-gallery')]) input.onchange = () => add(input);
  $('#photo-more').onclick = () => { count += PAGE; watch(); };

  return {
    open() {
      $('#photo-day').value = $('#photo-day').max = dayString(new Date());
      watch();
    },
  };
}
