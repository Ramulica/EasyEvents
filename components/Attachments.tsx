import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/ui';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import type { IconName } from '@/lib/categories';
import {
  formatBytes,
  isImageType,
  openFile,
  pickDocuments,
  pickImages,
  useSignedUrl,
  type PickedFile,
} from '@/lib/files';
import { fonts, radii, spacing } from '@/lib/theme';
import type { Attachment } from '@/lib/types';

function fileIcon(mimeType: string): IconName {
  if (mimeType === 'application/pdf') return 'document-text-outline';
  if (/sheet|excel|csv/.test(mimeType)) return 'grid-outline';
  if (/presentation|powerpoint/.test(mimeType)) return 'easel-outline';
  if (isImageType(mimeType)) return 'image-outline';
  return 'document-outline';
}

function fileKind(name: string) {
  const ext = name.includes('.') ? name.split('.').pop() : '';
  return (ext ?? '').toUpperCase().slice(0, 5);
}

function Thumb({
  attachment,
  wide,
  onPress,
  onRemove,
}: {
  attachment: Attachment;
  wide: boolean;
  onPress: () => void;
  onRemove?: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const url = useSignedUrl(attachment.path);
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={attachment.name}
      style={[
        wide ? styles.thumbWide : styles.thumb,
        { backgroundColor: colors.aquaSoft, borderColor: colors.line },
      ]}>
      {url ? (
        <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <ActivityIndicator color={colors.ocean} />
      )}
      {onRemove ? (
        <Pressable
          onPress={onRemove}
          hitSlop={8}
          accessibilityLabel={t('common.remove')}
          style={styles.thumbRemove}>
          <Ionicons name="close" size={14} color="#fff" />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

function Viewer({ attachment, onClose }: { attachment: Attachment | null; onClose: () => void }) {
  const { t } = useI18n();
  const url = useSignedUrl(attachment?.path);
  return (
    <Modal visible={Boolean(attachment)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.viewer}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        {url ? (
          <Image source={{ uri: url }} style={styles.viewerImage} resizeMode="contain" />
        ) : (
          <ActivityIndicator color="#fff" size="large" />
        )}
        <View style={styles.viewerBar}>
          <Text style={styles.viewerName} numberOfLines={1}>
            {attachment?.name}
          </Text>
          {attachment ? (
            <Pressable
              onPress={() => openFile(attachment.path).catch(() => undefined)}
              hitSlop={10}
              accessibilityLabel={t('files.open')}>
              <Ionicons name="open-outline" size={22} color="#fff" />
            </Pressable>
          ) : null}
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={t('common.close')}>
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/** Photos as thumbnails, other files as rows. Tap to open. */
export function AttachmentList({
  attachments,
  onRemove,
  light,
}: {
  attachments: Attachment[];
  onRemove?: (attachment: Attachment) => void;
  /** Rows on a coloured background (own chat bubble). */
  light?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [viewing, setViewing] = useState<Attachment | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  if (attachments.length === 0) return null;
  const images = attachments.filter((a) => isImageType(a.mimeType));
  const files = attachments.filter((a) => !isImageType(a.mimeType));

  return (
    <View style={styles.list}>
      {images.length > 0 ? (
        <View style={styles.thumbRow}>
          {images.map((attachment) => (
            <Thumb
              key={attachment.id}
              attachment={attachment}
              wide={images.length === 1}
              onPress={() => setViewing(attachment)}
              onRemove={onRemove ? () => onRemove(attachment) : undefined}
            />
          ))}
        </View>
      ) : null}
      {files.map((attachment) => (
        <Pressable
          key={attachment.id}
          onPress={async () => {
            try {
              setFailed(null);
              await openFile(attachment.path);
            } catch {
              setFailed(attachment.id);
            }
          }}
          style={[
            styles.fileRow,
            {
              backgroundColor: light ? 'rgba(255,255,255,0.16)' : colors.mist,
              borderColor: light ? 'rgba(255,255,255,0.3)' : colors.line,
            },
          ]}>
          <View style={[styles.fileIcon, { backgroundColor: light ? 'rgba(255,255,255,0.2)' : colors.coralSoft }]}>
            <Ionicons name={fileIcon(attachment.mimeType)} size={18} color={light ? '#fff' : colors.coral} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.fileName, { color: light ? '#fff' : colors.ink }]} numberOfLines={1}>
              {attachment.name}
            </Text>
            <Text style={[styles.fileMeta, { color: light ? 'rgba(255,255,255,0.8)' : colors.inkSoft }]}>
              {failed === attachment.id
                ? t('files.openError')
                : [fileKind(attachment.name), formatBytes(attachment.sizeBytes)].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {onRemove ? (
            <Pressable onPress={() => onRemove(attachment)} hitSlop={10} accessibilityLabel={t('common.remove')}>
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
            </Pressable>
          ) : (
            <Ionicons name="download-outline" size={18} color={light ? '#fff' : colors.inkSoft} />
          )}
        </Pressable>
      ))}
      <Viewer attachment={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

/** Files chosen but not uploaded yet, with buttons to add more. */
export function FilePickerField({
  files,
  onChange,
  disabled,
}: {
  files: PickedFile[];
  onChange: (files: PickedFile[]) => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);

  const add = async (kind: 'photo' | 'file') => {
    try {
      setError(null);
      const picked = kind === 'photo' ? await pickImages({ multiple: true }) : await pickDocuments(true);
      if (picked.length) onChange([...files, ...picked].slice(0, 10));
    } catch (e) {
      setError(e instanceof Error && e.message === 'permission' ? t('files.permission') : t('files.pickError'));
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <PendingFiles files={files} onChange={onChange} />
      <View style={styles.pickRow}>
        <Button
          small
          variant="secondary"
          icon="image-outline"
          label={t('files.addPhoto')}
          disabled={disabled}
          onPress={() => add('photo')}
          style={{ flex: 1 }}
        />
        <Button
          small
          variant="secondary"
          icon="attach-outline"
          label={t('files.addFile')}
          disabled={disabled}
          onPress={() => add('file')}
          style={{ flex: 1 }}
        />
      </View>
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.bodyMedium }}>{error}</Text> : null}
    </View>
  );
}

export function PendingFiles({
  files,
  onChange,
}: {
  files: PickedFile[];
  onChange: (files: PickedFile[]) => void;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  if (files.length === 0) return null;
  return (
    <View style={styles.thumbRow}>
      {files.map((file, index) => (
        <View
          key={`${file.uri}-${index}`}
          style={[styles.pending, { backgroundColor: colors.white, borderColor: colors.line }]}>
          {isImageType(file.mimeType) ? (
            <Image source={{ uri: file.uri }} style={styles.pendingImage} />
          ) : (
            <View style={[styles.pendingImage, styles.center, { backgroundColor: colors.coralSoft }]}>
              <Ionicons name={fileIcon(file.mimeType)} size={18} color={colors.coral} />
            </View>
          )}
          <Text style={[styles.pendingName, { color: colors.ink }]} numberOfLines={1}>
            {file.name}
          </Text>
          <Pressable
            onPress={() => onChange(files.filter((_, i) => i !== index))}
            hitSlop={8}
            accessibilityLabel={t('common.remove')}>
            <Ionicons name="close-circle" size={20} color={colors.inkSoft} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm, marginTop: spacing.sm },
  center: { alignItems: 'center', justifyContent: 'center' },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: {
    width: 96,
    height: 96,
    borderRadius: radii.sm,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbWide: {
    width: '100%',
    height: 190,
    borderRadius: radii.md,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbRemove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileRow: {
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  fileIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileName: { fontFamily: fonts.bodyMedium, fontSize: 14 },
  fileMeta: { fontFamily: fonts.body, fontSize: 12, marginTop: 1 },
  pickRow: { flexDirection: 'row', gap: spacing.sm },
  pending: {
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: 6,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 220,
  },
  pendingImage: { width: 36, height: 36, borderRadius: 8 },
  pendingName: { fontFamily: fonts.bodyMedium, fontSize: 13, flexShrink: 1 },
  viewer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerImage: { width: '100%', height: '82%' },
  viewerBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 48,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  viewerName: { color: '#fff', fontFamily: fonts.bodyMedium, flex: 1 },
});
