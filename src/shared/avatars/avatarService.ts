/**
 * Set / remove a profile photo. The picture is cropped to a centred square and
 * shrunk to 256 px on the device (WebP, JPEG where the browser can't encode
 * WebP), so uploads are ~10–30 KB whatever the camera produced.
 */
import { supabase } from '@shared/api/supabaseClient';
import { getActiveOrgId } from '@shared/api/orgScope';
import { AVATARS_BUCKET, primeAvatarUrl, refreshAvatars, setAvatarPath } from './avatarStore';
import { isPhotoPath, PRESET_PREFIX } from './presets';

export const AVATAR_SIZE = 256;
/** Bigger originals are refused before decoding (phones make ~3–12 MB). */
export const AVATAR_MAX_INPUT_BYTES = 25 * 1024 * 1024;

export class AvatarError extends Error {
    constructor(public code: 'not_image' | 'too_big' | 'decode' | 'upload') {
        super(code);
    }
}

/** Side + offsets of the centred square crop of a w×h picture. */
export function squareCrop(w: number, h: number): { side: number; sx: number; sy: number } {
    const side = Math.min(w, h);
    return { side, sx: Math.round((w - side) / 2), sy: Math.round((h - side) / 2) };
}

async function shrink(file: File): Promise<Blob> {
    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
        throw new AvatarError('decode');
    }
    const { side, sx, sy } = squareCrop(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new AvatarError('decode');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    bitmap.close?.();
    const encode = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.85));
    // Older Safari returns PNG for an unsupported type — fall back to JPEG then.
    const webp = await encode('image/webp');
    if (webp && webp.type === 'image/webp') return webp;
    const jpeg = await encode('image/jpeg');
    if (!jpeg) throw new AvatarError('decode');
    return jpeg;
}

const randomName = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);

/** Upload a new photo for me; the old file is removed afterwards. */
export async function uploadMyAvatar(userId: string, file: File): Promise<void> {
    if (!file.type.startsWith('image/') && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) throw new AvatarError('not_image');
    if (file.size > AVATAR_MAX_INPUT_BYTES) throw new AvatarError('too_big');
    const org = getActiveOrgId();
    if (!org) throw new AvatarError('upload');

    const blob = await shrink(file);
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${org}/${userId}/${randomName()}.${ext}`;
    const { error: upErr } = await supabase.storage.from(AVATARS_BUCKET).upload(path, blob, { contentType: blob.type, upsert: false });
    if (upErr) throw new AvatarError('upload');
    const { data: old, error } = await supabase.rpc('set_my_avatar', { p_path: path });
    if (error) {
        await supabase.storage.from(AVATARS_BUCKET).remove([path]);
        throw new AvatarError('upload');
    }
    primeAvatarUrl(path, blob);
    setAvatarPath(userId, path);
    if (isPhotoPath(typeof old === 'string' ? old : null)) await supabase.storage.from(AVATARS_BUCKET).remove([old as string]);
    void refreshAvatars();
}

/** Use a ready-made picture (`preset:<key>`); an uploaded photo it replaces is deleted. */
export async function setMyPreset(userId: string, key: string): Promise<void> {
    const path = `${PRESET_PREFIX}${key}`;
    const { data: old, error } = await supabase.rpc('set_my_avatar', { p_path: path });
    if (error) throw new AvatarError('upload');
    setAvatarPath(userId, path);
    if (isPhotoPath(typeof old === 'string' ? old : null)) await supabase.storage.from(AVATARS_BUCKET).remove([old as string]);
}

/**
 * Clear someone's photo (mine, or — moderation — a member I manage). Returns
 * an undo that puts it back; `commit` deletes the file once undo is no longer
 * offered.
 */
export async function removeAvatar(userId: string): Promise<{ undo: () => Promise<void>; commit: () => Promise<void> } | null> {
    const { data: old, error } = await supabase.rpc('remove_avatar', { p_user: userId });
    if (error) throw new AvatarError('upload');
    setAvatarPath(userId, null);
    if (typeof old !== 'string' || !old) return null;
    return {
        // Only my own photo can be put back by me (set_my_avatar is self-only).
        undo: async () => {
            const { error: e } = await supabase.rpc('set_my_avatar', { p_path: old });
            if (!e) setAvatarPath(userId, old);
        },
        commit: async () => {
            if (isPhotoPath(old)) await supabase.storage.from(AVATARS_BUCKET).remove([old]);
        },
    };
}
