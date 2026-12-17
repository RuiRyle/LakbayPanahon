import {auth} from './firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js';
import {readTeacherEvidence} from './teacher-application-client.js';
import {teacherEvidenceType} from './teacher-application-policy.js';

let dialog, url, image, download;
let previewGeneration=0;

export function closeTeacherEvidence() {
    ++previewGeneration;
    close();
}

function clearPreview() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    image?.removeAttribute('src');
    download?.removeAttribute('href');
}

function close() {
    if (dialog?.open) dialog.close();
    clearPreview();
}

function createDialog() {
    dialog = document.createElement('dialog');
    dialog.className = 'private-evidence-dialog';
    dialog.setAttribute('aria-labelledby', 'teacherEvidenceDialogTitle');
    const title = document.createElement('h2');
    title.id = 'teacherEvidenceDialogTitle';
    title.textContent = 'Private qualification evidence';
    image = document.createElement('img');
    image.className = 'application-image';
    image.alt = 'Supporting image from the teacher application';
    download = document.createElement('a');
    download.className = 'application-primary teacher-evidence-download';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Close';
    button.addEventListener('click', close);
    dialog.append(title, image, download, button);
    dialog.addEventListener('close', () => {
        if (!dialog.open) clearPreview();
    });
    document.body.append(dialog);
}

export async function showTeacherEvidence(uid, application) {
    const request=++previewGeneration;
    const user = auth.currentUser;
    const data = await readTeacherEvidence(uid, application);
    if(request!==previewGeneration)return;
    if (auth.currentUser !== user) throw Error('Your session changed.');
    if (!data || data.expired || data.unavailable) throw Error('This file is missing or expired. Ask for a new file if you still need it.');
    const type = teacherEvidenceType(data.mime);
    if (!type || typeof data.data !== 'string' || data.data.length > Math.ceil(type.maxBytes / 3) * 4) {
        throw Error('This supporting file type is unavailable.');
    }

    const bytes = Uint8Array.from(atob(data.data), char => char.charCodeAt(0));
    if (!bytes.length || bytes.length > type.maxBytes) throw Error('This supporting file has an invalid size.');
    close();
    if (!dialog) createDialog();
    url = URL.createObjectURL(new Blob([bytes], {type: data.mime}));
    const isImage = data.mime.startsWith('image/');
    image.hidden = !isImage;
    download.hidden = isImage;
    if (isImage) image.src = url;
    else {
        download.href = url;
        download.download = 'teaching-evidence.' + type.extension;
        download.textContent = 'Download ' + type.extension.toUpperCase();
    }
    dialog.showModal();
}

window.addEventListener('pagehide', closeTeacherEvidence);
onAuthStateChanged(auth, closeTeacherEvidence);
