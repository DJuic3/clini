import 'dart:io';
import 'dart:typed_data';

import 'package:gal/gal.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../models/models.dart';

enum CareMediaSaveResult {
  gallery,
  downloads,
  shared,
}

String safeMediaFileName(CareMessage message) {
  final raw = (message.mediaName ?? '').trim();
  final cleaned = raw
      .replaceAll(RegExp(r'[^\w.\- ]+'), '_')
      .replaceAll(RegExp(r'\s+'), '_')
      .trim();
  if (cleaned.isNotEmpty) return cleaned;

  final ext = _extensionFor(message);
  if (message.isImage) return 'care_photo_${message.id}$ext';
  if (message.isVoice) return 'care_voice_${message.id}$ext';
  return 'care_file_${message.id}$ext';
}

String _extensionFor(CareMessage message) {
  final fromName = p.extension(message.mediaName ?? '');
  if (fromName.isNotEmpty) return fromName;
  final mime = (message.mediaMime ?? '').toLowerCase();
  if (mime.contains('jpeg') || mime == 'image/jpg') return '.jpg';
  if (mime.contains('png')) return '.png';
  if (mime.contains('webp')) return '.webp';
  if (mime.contains('gif')) return '.gif';
  if (mime.contains('pdf')) return '.pdf';
  if (mime.contains('mpeg') || mime.contains('mp3')) return '.mp3';
  if (mime.contains('mp4') || mime.contains('m4a') || mime.contains('aac')) {
    return '.m4a';
  }
  if (mime.contains('wav')) return '.wav';
  if (mime.startsWith('image/')) return '.jpg';
  if (mime.startsWith('audio/')) return '.m4a';
  return '';
}

Future<File> writeCareMediaTempFile({
  required CareMessage message,
  required List<int> bytes,
}) async {
  final dir = await getTemporaryDirectory();
  final name = safeMediaFileName(message);
  final file = File(p.join(dir.path, 'dl_${message.id}_$name'));
  await file.writeAsBytes(bytes, flush: true);
  return file;
}

/// Saves an attachment onto the device.
/// Images go to the photo gallery; other files open the system share/save sheet
/// after writing a local copy (user can pick Downloads / Files).
Future<CareMediaSaveResult> saveCareMediaToDevice({
  required CareMessage message,
  required List<int> bytes,
}) async {
  final name = safeMediaFileName(message);
  final data = Uint8List.fromList(bytes);

  if (message.isImage) {
    final hasAccess = await Gal.hasAccess(toAlbum: true);
    if (!hasAccess) {
      await Gal.requestAccess(toAlbum: true);
    }
    await Gal.putImageBytes(data, name: p.basenameWithoutExtension(name));
    return CareMediaSaveResult.gallery;
  }

  final file = await writeCareMediaTempFile(message: message, bytes: bytes);

  // Best-effort: copy into public Downloads on Android when writable.
  if (Platform.isAndroid) {
    final downloads = Directory('/storage/emulated/0/Download');
    if (await downloads.exists()) {
      try {
        final dest = File(p.join(downloads.path, name));
        await dest.writeAsBytes(data, flush: true);
        return CareMediaSaveResult.downloads;
      } catch (_) {
        // Fall through to share sheet (scoped storage).
      }
    }
  }

  await SharePlus.instance.share(
    ShareParams(
      files: [
        XFile(
          file.path,
          mimeType: message.mediaMime,
          name: name,
        ),
      ],
      subject: name,
      text: 'CliniVoice attachment',
    ),
  );
  return CareMediaSaveResult.shared;
}
