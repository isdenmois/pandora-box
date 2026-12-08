import type { toBackup } from '@server/domain'
import { posterRestoreFor } from './poster-fields'

export type BackupTable = keyof typeof toBackup

/**
 * Rows written before the column split still carry the remote URL in `poster` with no source, and
 * nothing else would ever localize them (the migration has already run on this database). The
 * poster tables go through the same mapping as a create; every other table is restored as-is.
 */
function withLocalPoster(table: BackupTable, row: Record<string, unknown>) {
  if (table !== 'movie' && table !== 'series' && table !== 'game') {
    return row
  }

  const fields = posterRestoreFor(String(row.id), typeof row.poster === 'string' ? row.poster : null)

  return fields ? { ...row, ...fields } : row
}

/**
 * Pre-migration backups carry `userId` and no `createdBy`. Map that to the creator, assigning the
 * ownerless rows to the first admin in the backup (falling back to its first user). New backups
 * already have `createdBy`, so this is a no-op for them. Games have never had a legacy shape and
 * have no `private` column, so they must stay out of this branch.
 */
function withOwnership(table: BackupTable, row: Record<string, unknown>, fallbackCreatorId: string | null) {
  if (table !== 'movie' && table !== 'series') {
    return row
  }

  const rest = { ...row }
  const legacyUserId = rest.userId

  delete rest.userId

  const createdBy =
    (typeof rest.createdBy === 'string' && rest.createdBy) ||
    (typeof legacyUserId === 'string' && legacyUserId) ||
    fallbackCreatorId

  if (!createdBy) {
    throw new Error('Backup contains rows without an owner and no user to assign them to')
  }

  return {
    ...rest,
    createdBy,
    private: rest.private ?? false,
  }
}

/** `recommendedBy` was dropped from the schema; backups taken before that must not carry it in. */
function withoutRetiredColumns(row: Record<string, unknown>) {
  const clean = { ...row }

  delete clean.recommendedBy

  return clean
}

export function normalizeRow(table: BackupTable, row: Record<string, unknown>, fallbackCreatorId: string | null) {
  return withLocalPoster(table, withOwnership(table, withoutRetiredColumns(row), fallbackCreatorId))
}
