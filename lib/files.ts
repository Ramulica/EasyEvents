import * as DocumentPicker from 'expo-document-picker';
import { File as LocalFile } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { requireSupabase } from './supabase';

/** Private storage bucket. Every path starts with the event id, which is what the access rules check. */
export const FILE_BUCKET = 'event-files';

/** Keep in sync with the bucket's allowed types in supabase/upgrade_v2.sql. */
export const DOCUMENT_TYPES = [
  'application/pdf',
  'image/*',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];

export type PickedFile = {
  uri: string;
  name: string;
  mimeType: string;
  size: number | null;
  /** Browser File object (web only). */
  webFile?: Blob;
};

export type FileFolder =
  | 'info'
  | 'news'
  | 'activity'
  | 'cover'
  | `chat/${string}`
  | `avatars/${string}`;

const EXTENSION_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  txt: 'text/plain',
  csv: 'text/csv',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function guessType(name: string, given?: string | null) {
  if (given && given !== 'application/octet-stream') return given;
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_TYPES[ext] ?? given ?? 'application/octet-stream';
}

function uniqueId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function safeName(name: string) {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[^\w.\- ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/\.{2,}/g, '.');
  return (cleaned || 'file').slice(-80);
}

/** Where a new file goes: `{event}/{folder}/{unique}-{name}`. */
export function newFilePath(eventId: string, folder: FileFolder, name: string) {
  return `${eventId}/${folder}/${uniqueId()}-${safeName(name)}`;
}

/** A host's own account photo lives outside any event: `accounts/{user}/{unique}-{name}`. */
export function newAccountFilePath(userId: string, name: string) {
  return `accounts/${userId}/${uniqueId()}-${safeName(name)}`;
}

export function isImageType(mimeType: string) {
  return mimeType.startsWith('image/');
}

export function formatBytes(bytes: number) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Picks one spreadsheet file for the guest list import. */
export async function pickCsv(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel'],
    multiple: false,
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.name || 'guests.csv',
    mimeType: guessType(asset.name || '', asset.mimeType),
    size: asset.size ?? null,
    webFile: asset.file,
  };
}

/** Reads a picked file as text. */
export async function readPickedText(file: PickedFile): Promise<string> {
  if (file.webFile) return file.webFile.text();
  if (Platform.OS === 'web') {
    const response = await fetch(file.uri);
    return response.text();
  }
  return new LocalFile(file.uri).text();
}

/** System file picker: PDFs, images and office documents. */
export async function pickDocuments(multiple = true): Promise<PickedFile[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: DOCUMENT_TYPES,
    multiple,
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled) return [];
  return result.assets.map((asset) => ({
    uri: asset.uri,
    name: asset.name || 'file',
    mimeType: guessType(asset.name || '', asset.mimeType),
    size: asset.size ?? null,
    webFile: asset.file,
  }));
}

/** Photo library picker. Returns [] when cancelled; throws 'permission' when access is denied. */
export async function pickImages(options?: { multiple?: boolean; square?: boolean }): Promise<PickedFile[]> {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) throw new Error('permission');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.8,
    allowsMultipleSelection: Boolean(options?.multiple) && !options?.square,
    allowsEditing: Boolean(options?.square),
    aspect: options?.square ? [1, 1] : undefined,
  });
  if (result.canceled) return [];
  return result.assets.map((asset, index) => {
    const mimeType = guessType(asset.fileName ?? asset.uri, asset.mimeType);
    const ext = Object.keys(EXTENSION_TYPES).find((key) => EXTENSION_TYPES[key] === mimeType) ?? 'jpg';
    return {
      uri: asset.uri,
      name: asset.fileName || `photo-${index + 1}.${ext}`,
      mimeType,
      size: asset.fileSize ?? null,
      webFile: asset.file,
    };
  });
}

async function readBody(file: PickedFile): Promise<Blob | Uint8Array> {
  if (file.webFile) return file.webFile;
  if (Platform.OS === 'web') {
    const response = await fetch(file.uri);
    return response.blob();
  }
  return new LocalFile(file.uri).bytes();
}

export async function uploadFile(path: string, file: PickedFile) {
  const supabase = requireSupabase();
  const body = await readBody(file);
  const { error } = await supabase.storage.from(FILE_BUCKET).upload(path, body, {
    contentType: file.mimeType,
    upsert: false,
    cacheControl: '3600',
  });
  if (error) {
    if (/bucket not found/i.test(error.message)) {
      throw new Error('File storage is not set up yet. Run supabase/upgrade_v2.sql in Supabase.');
    }
    if (/mime|type/i.test(error.message)) throw new Error('This file type is not supported.');
    if (/size|large|exceed/i.test(error.message)) throw new Error('This file is too large.');
    if (/row-level|policy|unauthorized|not allowed/i.test(error.message)) {
      throw new Error('You are not allowed to add files here.');
    }
    throw new Error(error.message);
  }
}

/** Best effort: a failed cleanup must never block the user. */
export async function removeFiles(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => Boolean(p));
  if (!list.length) return;
  try {
    await requireSupabase().storage.from(FILE_BUCKET).remove(list);
  } catch (error) {
    console.warn('Could not remove files', error);
  }
}

// Signed links are short lived; cache them so lists do not re-sign on every render.
const SIGN_SECONDS = 60 * 60;
const REUSE_MS = 50 * 60 * 1000;
const signedCache = new Map<string, { url: string; at: number }>();
const pending = new Map<string, Promise<string | null>>();

export function isStoragePath(value: string | null | undefined): value is string {
  return Boolean(value) && !/^(https?:|data:|blob:|file:|content:|ph:|assets-library:)/i.test(value as string);
}

export function cachedSignedUrl(path: string | null | undefined) {
  if (!path) return null;
  if (!isStoragePath(path)) return path;
  const hit = signedCache.get(path);
  return hit && Date.now() - hit.at < REUSE_MS ? hit.url : null;
}

export async function getSignedUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  if (!isStoragePath(path)) return path;
  const cached = cachedSignedUrl(path);
  if (cached) return cached;
  const running = pending.get(path);
  if (running) return running;

  const request = (async () => {
    try {
      const { data, error } = await requireSupabase()
        .storage.from(FILE_BUCKET)
        .createSignedUrl(path, SIGN_SECONDS);
      if (error || !data?.signedUrl) return null;
      signedCache.set(path, { url: data.signedUrl, at: Date.now() });
      return data.signedUrl;
    } catch {
      return null;
    } finally {
      pending.delete(path);
    }
  })();
  pending.set(path, request);
  return request;
}

/** Resolves a storage path (or plain URL) to something an <Image> can show. */
export function useSignedUrl(path: string | null | undefined) {
  const [resolved, setResolved] = useState<{ path: string; url: string | null } | null>(null);
  const immediate = cachedSignedUrl(path);

  useEffect(() => {
    if (!path || immediate) return;
    let cancelled = false;
    getSignedUrl(path).then((url) => {
      if (!cancelled) setResolved({ path, url });
    });
    return () => {
      cancelled = true;
    };
  }, [path, immediate]);

  if (!path) return null;
  if (immediate) return immediate;
  return resolved?.path === path ? resolved.url : null;
}

/** Opens a stored file in the browser / system viewer. */
export async function openFile(path: string) {
  const url = await getSignedUrl(path);
  if (!url) throw new Error('Could not open this file.');
  await Linking.openURL(url);
}
