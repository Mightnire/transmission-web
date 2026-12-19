import { t } from '../locales';

export type ErrorSeverity = 'ok' | 'wait' | 'warn' | 'error';
export type SuggestedTorrentAction = 'verify' | 'setLocation' | 'reannounce';

export interface FormattedTrackerStatus {
  label: string;
  level: ErrorSeverity;
  hint?: string;
  raw: string;
}

export interface FormattedTorrentError {
  message: string;
  help: string;
  raw: string;
  isTruncated: boolean;
  suggestedActions: SuggestedTorrentAction[];
}

export interface RpcErrorLike {
  status?: number;
  statusText?: string;
  responseBody?: string;
  rpcResult?: string;
  method?: string;
  message?: string;
}

// 128-byte buffer (127 chars + NUL) limit on internal tr_torrent.errorString in Transmission 3.x
const TR_TORRENT_ERROR_MAX_LEN = 127;

/**
 * Mapping of common Linux / router POSIX tr_strerror(errno) strings
 * to locale keys under `posixError.*` and contextual help keys.
 */
const POSIX_ERROR_ENTRIES: ReadonlyArray<{
  pattern: string;
  key: string;
  helpKey?: string;
  actions?: SuggestedTorrentAction[];
}> = [
    { pattern: 'No space left on device', key: 'noSpace', helpKey: 'helpNoSpace', actions: ['setLocation'] },
    { pattern: 'Permission denied', key: 'permissionDenied', helpKey: 'helpPermission', actions: ['setLocation'] },
    { pattern: 'Read-only file system', key: 'readOnlyFs', helpKey: 'helpReadOnly', actions: ['setLocation', 'verify'] },
    { pattern: 'No such file or directory', key: 'noSuchFile', helpKey: 'helpNoSuchFile', actions: ['setLocation', 'verify'] },
    { pattern: 'Input/output error', key: 'ioError', helpKey: 'helpIoError', actions: ['verify'] },
    { pattern: 'File exists', key: 'fileExists', helpKey: 'helpFileExists', actions: ['setLocation', 'verify'] },
    { pattern: 'Invalid argument', key: 'invalidArgument', helpKey: 'helpInvalidArg', actions: ['setLocation'] },
    { pattern: 'Too many open files', key: 'tooManyOpenFiles', helpKey: 'helpBusyOrOpenFiles', actions: ['verify'] },
    { pattern: 'File name too long', key: 'nameTooLong', helpKey: 'helpNameTooLong', actions: ['setLocation'] },
    { pattern: 'Device or resource busy', key: 'resourceBusy', helpKey: 'helpBusyOrOpenFiles', actions: ['verify'] },
    { pattern: 'Operation not permitted', key: 'operationNotPermitted', helpKey: 'helpPermission', actions: ['setLocation'] },
  ];

/**
 * HTTP status codes covered by tr_webGetResponseStr (web.c) plus 429 (which C maps to Unknown Error).
 */
const HTTP_STATUS_KEYS: Readonly<Record<number, string>> = {
  0: 'http0',
  400: 'http400',
  401: 'http401',
  402: 'http402',
  403: 'http403',
  404: 'http404',
  405: 'http405',
  407: 'http407',
  408: 'http408',
  409: 'http409',
  410: 'http410',
  413: 'http413',
  414: 'http414',
  421: 'http421',
  429: 'http429',
  500: 'http500',
  502: 'http502',
  503: 'http503',
  504: 'http504',
};

/**
 * Common evutil_gai_strerror strings returned inside `DNS Lookup failed: %s`.
 */
const GAI_ERROR_KEYS: ReadonlyArray<{ pattern: RegExp; key: string }> = [
  { pattern: /name or service not known|nodename nor servname/i, key: 'gaiNotKnown' },
  { pattern: /temporary failure in name resolution|try again/i, key: 'gaiTempFailure' },
  { pattern: /no address associated with hostname/i, key: 'gaiNoAddress' },
];

/**
 * Exact RPC `data.result` error strings from rpcimpl.c mapped to `rpcError.*`.
 */
const EXACT_RPC_RESULT_KEYS: Readonly<Record<string, string>> = {
  'no method name': 'noMethodName',
  'invalid argument': 'invalidArgument',
  'no fields specified': 'noFieldsSpecified',
  'labels cannot be empty': 'labelsEmpty',
  'labels cannot contain comma (,) character': 'labelsComma',
  'labels cannot contain duplicates': 'labelsDuplicates',
  'file index out of range': 'fileIndexOutOfRange',
  'error setting announce list': 'errorSettingAnnounceList',
  'no location': 'noLocation',
  'new location path is not absolute': 'newLocationNotAbsolute',
  'torrent-rename-path requires 1 torrent': 'renameRequiresOneTorrent',
  'no filename or metainfo specified': 'noFilenameOrMetainfo',
  'download directory path is not absolute': 'downloadDirNotAbsolute',
  'invalid or corrupt torrent file': 'invalidTorrentFile',
  'duplicate torrent': 'duplicateTorrent',
  'incomplete torrents directory path is not absolute': 'incompleteDirNotAbsolute',
  'directory path argument is missing': 'dirPathMissing',
  'directory path argument is not absolute': 'dirPathNotAbsolute',
};

function findPosixEntry(raw: string) {
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  return POSIX_ERROR_ENTRIES.find((entry) => lower === entry.pattern.toLowerCase());
}

/**
 * Translate a POSIX `tr_strerror(errno)` string if recognized.
 */
export function translatePosixError(raw: string): string | null {
  const entry = findPosixEntry(raw);
  return entry ? t(`posixError.${entry.key}`) : null;
}

/**
 * Return localized short description for an HTTP status code from `web.c` (plus 429).
 */
export function getHttpStatusReason(code: number): string | null {
  const key = HTTP_STATUS_KEYS[code];
  return key ? t(`httpStatus.${key}`) : null;
}

function formatHttpErrorSummary(code: number, rawReason?: string): string {
  const localizedReason = getHttpStatusReason(code);
  if (localizedReason) {
    return t('trackerStatus.httpErrorWithReason', { code, reason: localizedReason });
  }
  if (rawReason && !/^unknown error$/i.test(rawReason.trim())) {
    return t('trackerStatus.httpErrorWithReason', { code, reason: rawReason.trim() });
  }
  return t('trackerStatus.httpError', { code });
}

function detectTrackerKeywordHint(lowerText: string): { level: ErrorSeverity; hint: string } | null {
  if (
    lowerText.includes('unregistered') ||
    lowerText.includes('not registered') ||
    lowerText.includes('torrent not found') ||
    lowerText.includes('unknown torrent')
  ) {
    return { level: 'error', hint: t('trackerStatus.hintUnregistered') };
  }
  if (lowerText.includes('passkey') || lowerText.includes('authkey') || lowerText.includes('invalid auth')) {
    return { level: 'error', hint: t('trackerStatus.hintPasskey') };
  }
  if (
    lowerText.includes('too many') ||
    lowerText.includes('rate limit') ||
    lowerText.includes('limit reached') ||
    lowerText.includes('cooldown') ||
    lowerText.includes('temporarily')
  ) {
    return { level: 'warn', hint: t('trackerStatus.hintTooMany') };
  }
  if (
    lowerText.includes('banned') ||
    lowerText.includes('disabled') ||
    lowerText.includes('blacklisted') ||
    lowerText.includes('client not allowed')
  ) {
    return { level: 'error', hint: t('trackerStatus.hintBanned') };
  }
  return null;
}

/**
 * Format Tracker `lastAnnounceResult` / `lastScrapeResult` (or tracker errorString).
 * Matches all Transmission OG 3.07.2 built-in templates and keeps site passthrough messages intact with optional hints.
 */
export function formatTrackerStatus(result?: string, _announced = false): FormattedTrackerStatus {
  const raw = (result || '').trim();
  if (!raw) {
    return { label: t('detail.trackers.waiting'), level: 'wait', raw: '' };
  }

  const lower = raw.toLowerCase();

  if (lower === 'success') {
    return { label: t('trackerStatus.success'), level: 'ok', raw };
  }

  // HTTP response code (matches both full `Tracker gave HTTP response code 404 (Not Found)` and truncated forms)
  const httpMatch = raw.match(/HTTP response code (\d+)(?:\s*\(([^)]*)\)?)?/i);
  if (httpMatch) {
    const code = Number(httpMatch[1]);
    if (!code) {
      return { label: t('trackerStatus.connectionFailed'), level: 'error', raw };
    }
    const level: ErrorSeverity =
      code === 429 || code === 408
        ? 'warn'
        : code >= 500 || code === 401 || code === 403 || code === 404 || code === 410
          ? 'error'
          : 'warn';
    const hint = code === 429 ? t('trackerStatus.hintTooMany') : undefined;
    return { label: formatHttpErrorSummary(code, httpMatch[2]), level, hint, raw };
  }

  if (lower.startsWith('could not connect to tracker') || lower.includes('could not connect')) {
    return { label: t('trackerStatus.couldNotConnect'), level: 'error', raw };
  }

  if (lower.startsWith('tracker did not respond')) {
    return { label: t('trackerStatus.didNotRespond'), level: 'error', raw };
  }

  if (lower === 'connection failed' || lower.startsWith('connection failed')) {
    return { label: t('trackerStatus.connectionFailed'), level: 'error', raw };
  }

  if (lower === 'unknown error') {
    return { label: t('trackerStatus.unknownError'), level: 'error', raw };
  }

  const dnsMatch = raw.match(/^DNS Lookup failed:\s*(.+)$/i);
  if (dnsMatch) {
    const rawDetail = dnsMatch[1].trim();
    const gai = GAI_ERROR_KEYS.find((g) => g.pattern.test(rawDetail));
    const detail = gai ? t(`trackerStatus.${gai.key}`) : rawDetail;
    return { label: t('trackerStatus.dnsFailed', { detail }), level: 'error', raw };
  }

  if (lower.includes('timeout') || lower.includes('timed out')) {
    return { label: t('trackerStatus.timeout'), level: 'error', raw };
  }

  if (lower.includes('access denied') || lower.includes('unauthorized') || lower.includes('forbidden') || /\b(401|403)\b/.test(lower)) {
    return { label: t('trackerStatus.accessDenied'), level: 'error', raw };
  }

  // Server passthrough text (HTTP failure reason / warning message / UDP TAU_ACTION_ERROR)
  const kwHint = detectTrackerKeywordHint(lower);
  if (kwHint) {
    return { label: raw, level: kwHint.level, hint: kwHint.hint, raw };
  }

  if (lower.includes('429')) {
    return { label: raw, level: 'warn', hint: t('trackerStatus.hintTooMany'), raw };
  }

  if (/\b(4\d\d|5\d\d)\b/.test(lower) || lower.includes('error') || lower.includes('fail') || lower.includes('denied')) {
    return { label: raw, level: 'error', raw };
  }

  return { label: raw, level: 'warn', raw };
}

/**
 * Format `torrent.error` + `torrent.errorString` for table pills, cards, and detail error banners.
 * Uses prefix/substring matching to remain resilient to Transmission's 128-byte errorString truncation.
 */
export function formatTorrentError(error?: number, errorString?: string): FormattedTorrentError {
  const raw = (errorString || '').trim();
  const isTruncated = raw.length >= TR_TORRENT_ERROR_MAX_LEN;

  if (!raw) {
    if (error === 3) {
      return {
        message: t('status.errorLocal'),
        help: t('detail.errorAlert.localHelp'),
        raw: '',
        isTruncated: false,
        suggestedActions: ['verify', 'setLocation'],
      };
    }
    if (error === 1 || error === 2) {
      return {
        message: error === 1 ? t('status.errorTrackerWarning') : t('status.errorTracker'),
        help: t('detail.errorAlert.trackerHelp'),
        raw: '',
        isTruncated: false,
        suggestedActions: ['reannounce'],
      };
    }
    return {
      message: '',
      help: '',
      raw: '',
      isTruncated: false,
      suggestedActions: [],
    };
  }

  // 1. Local data missing (torrent.c)
  if (/^No data found!/i.test(raw)) {
    return {
      message: t('torrentError.noDataFound'),
      help: t('torrentError.helpNoDataFound'),
      raw,
      isTruncated,
      suggestedActions: ['setLocation', 'verify'],
    };
  }

  // 2. Corrupt piece detected during upload/read (peer-msgs.c)
  const corruptMatch = raw.match(/^Please Verify Local Data!\s*Piece #(\d+) is corrupt/i);
  if (corruptMatch) {
    return {
      message: t('torrentError.pieceCorrupt', { piece: corruptMatch[1] }),
      help: t('torrentError.helpPieceCorrupt'),
      raw,
      isTruncated,
      suggestedActions: ['verify'],
    };
  }

  // 3. Unusable magnet metadata (torrent-magnet.c)
  if (/^Magnet torrent'?s metadata is not usable/i.test(raw)) {
    return {
      message: t('torrentError.magnetMetadataUnusable'),
      help: t('torrentError.helpMagnetMetadata'),
      raw,
      isTruncated,
      suggestedActions: [],
    };
  }

  // 4. Unable to save .resume or .torrent file (resume.c / torrent.c)
  const resumeMatch = raw.match(/^Unable to save resume file:\s*(.+)$/i);
  if (resumeMatch) {
    const entry = findPosixEntry(resumeMatch[1]);
    const reason = entry ? t(`posixError.${entry.key}`) : resumeMatch[1].trim();
    return {
      message: t('torrentError.unableToSaveResume', { reason }),
      help: entry?.helpKey ? t(`torrentError.${entry.helpKey}`) : t('torrentError.helpSaveStateFile'),
      raw,
      isTruncated,
      suggestedActions: [],
    };
  }

  const torrentFileMatch = raw.match(/^Unable to save torrent file:\s*(.+)$/i);
  if (torrentFileMatch) {
    const entry = findPosixEntry(torrentFileMatch[1]);
    const reason = entry ? t(`posixError.${entry.key}`) : torrentFileMatch[1].trim();
    return {
      message: t('torrentError.unableToSaveTorrent', { reason }),
      help: entry?.helpKey ? t(`torrentError.${entry.helpKey}`) : t('torrentError.helpSaveStateFile'),
      raw,
      isTruncated,
      suggestedActions: [],
    };
  }

  // 5. Disk I/O `%s (%s)` from inout.c (do NOT require closing `)` due to 128-byte truncation!)
  for (const entry of POSIX_ERROR_ENTRIES) {
    const prefix = `${entry.pattern} (`;
    if (raw.toLowerCase().startsWith(prefix.toLowerCase())) {
      const rest = raw.slice(prefix.length);
      const cutAtParen = !isTruncated && rest.endsWith(')');
      const pathPart = cutAtParen ? rest.slice(0, -1) : rest;
      const suffix = !cutAtParen && isTruncated && !pathPart.endsWith('…') ? '…' : '';
      return {
        message: `${t(`posixError.${entry.key}`)} (${pathPart}${suffix})`,
        help: entry.helpKey ? t(`torrentError.${entry.helpKey}`) : t('detail.errorAlert.localHelp'),
        raw,
        isTruncated,
        suggestedActions: entry.actions || ['verify', 'setLocation'],
      };
    }
  }

  // 6. Tracker warning / error passed through to torrent.errorString (error === 1 | 2)
  if (error === 1 || error === 2) {
    const trackerFormatted = formatTrackerStatus(raw, true);
    return {
      message: trackerFormatted.label || raw,
      help: trackerFormatted.hint || t('detail.errorAlert.trackerHelp'),
      raw,
      isTruncated,
      suggestedActions: ['reannounce'],
    };
  }

  // 7. Generic fallback
  if (error === 3) {
    const directPosix = findPosixEntry(raw);
    if (directPosix) {
      return {
        message: t(`posixError.${directPosix.key}`),
        help: directPosix.helpKey ? t(`torrentError.${directPosix.helpKey}`) : t('detail.errorAlert.localHelp'),
        raw,
        isTruncated,
        suggestedActions: directPosix.actions || ['verify', 'setLocation'],
      };
    }
    return {
      message: raw,
      help: t('detail.errorAlert.localHelp'),
      raw,
      isTruncated,
      suggestedActions: ['verify', 'setLocation'],
    };
  }

  return {
    message: raw,
    help: '',
    raw,
    isTruncated,
    suggestedActions: [],
  };
}

function formatHttpGatewayError(status: number, statusText?: string, body?: string): string {
  const cleanBody = (body || '').trim();
  const lowerBody = cleanBody.toLowerCase();

  if (status === 401) {
    const attempts = cleanBody.match(/(\d+)\s+unsuccessful login attempts/i);
    if (attempts) {
      return t('rpcError.http401Attempts', { count: attempts[1] });
    }
    return t('rpcError.http401');
  }

  if (status === 403) {
    if (lowerBody.includes('too many unsuccessful login attempts')) {
      return t('rpcError.http403Locked');
    }
    if (lowerBody.includes('unauthorized ip address')) {
      return t('rpcError.http403Ip');
    }
    return t('rpcError.http403');
  }

  if (status === 404) return t('rpcError.http404');
  if (status === 405) return t('rpcError.http405');
  if (status === 409) return t('rpcError.http409');
  if (status === 421) return t('rpcError.http421');

  const reason = getHttpStatusReason(status) || statusText || String(status);
  if (status >= 500) {
    return t('rpcError.http5xx', { code: status, reason });
  }
  return t('rpcError.httpGeneric', { code: status, reason });
}

function formatRpcResultError(result: string, method?: string): string {
  const trimmed = result.trim();
  const lower = trimmed.toLowerCase();

  if (lower === 'method name not recognized') {
    return t('rpcError.methodNotRecognized', { method: method || 'unknown' });
  }

  const exactKey = EXACT_RPC_RESULT_KEYS[lower];
  if (exactKey) {
    return t(`rpcError.${exactKey}`);
  }

  // `gotMetadataFromURL: http error %ld: %s`
  const metaHttp = trimmed.match(/^gotMetadataFromURL:\s*http error\s+(-?\d+):\s*(.+)$/i);
  if (metaHttp) {
    const code = Number(metaHttp[1]);
    const reason = getHttpStatusReason(code) || metaHttp[2].trim();
    return t('rpcError.gotMetadataHttpError', { code, reason });
  }

  // `portTested: http error %ld: %s`
  const portHttp = trimmed.match(/^portTested:\s*http error\s+(-?\d+):\s*(.+)$/i);
  if (portHttp) {
    const code = Number(portHttp[1]);
    const reason = getHttpStatusReason(code) || portHttp[2].trim();
    return t('rpcError.portTestHttpError', { code, reason });
  }

  // `gotNewBlocklist: http error %ld: %s`
  const blockHttp = trimmed.match(/^gotNewBlocklist:\s*http error\s+(-?\d+):\s*(.+)$/i);
  if (blockHttp) {
    const code = Number(blockHttp[1]);
    const reason = getHttpStatusReason(code) || blockHttp[2].trim();
    return t('rpcError.blocklistHttpError', { code, reason });
  }

  // `Couldn't save file "%1$s": %2$s`
  const saveFile = trimmed.match(/^Couldn't save file "([^"]+)":\s*(.+)$/i);
  if (saveFile) {
    const reason = translatePosixError(saveFile[2]) || saveFile[2].trim();
    return t('rpcError.couldNotSaveFile', { path: saveFile[1], reason });
  }

  // `Error uncompressing blocklist: %s (%d)`
  const uncompress = trimmed.match(/^Error uncompressing blocklist:\s*(.+?)\s*\((-?\d+)\)\.?$/i);
  if (uncompress) {
    return t('rpcError.blocklistUncompressError', { reason: uncompress[1].trim(), code: uncompress[2] });
  }

  // Raw POSIX tr_strerror(errno) returned directly by `free-space` or `torrent-rename-path`
  const posix = translatePosixError(trimmed);
  if (posix) {
    return posix;
  }

  return trimmed;
}

/**
 * Convert browser fetch errors, HTTP gateway errors, and Transmission RPC errors into localized readable text.
 */
export function describeRpcOrNetworkError(err: unknown): string {
  const rpcErr = err && typeof err === 'object' ? (err as RpcErrorLike) : null;
  const raw = err instanceof Error ? err.message : String(err ?? '');

  if (rpcErr && typeof rpcErr.status === 'number') {
    return formatHttpGatewayError(rpcErr.status, rpcErr.statusText, rpcErr.responseBody);
  }

  if (rpcErr && typeof rpcErr.rpcResult === 'string' && rpcErr.rpcResult) {
    return formatRpcResultError(rpcErr.rpcResult, rpcErr.method);
  }

  if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(raw)) {
    return t('common.networkError');
  }

  const reqMatch = raw.match(/^RPC Request Failed \[([^\]]+)\]:\s*(\d+)\s*(.*)$/);
  if (reqMatch) {
    return formatHttpGatewayError(Number(reqMatch[2]), reqMatch[3]);
  }

  const rpcMatch = raw.match(/^RPC Error \[([^\]]+)\]:\s*(.+)$/);
  if (rpcMatch) {
    return formatRpcResultError(rpcMatch[2], rpcMatch[1]);
  }

  if (/unexpected token|is not valid json|json\.parse/i.test(raw)) {
    return t('rpcError.invalidJsonResponse');
  }

  return raw || t('common.unknownError');
}
