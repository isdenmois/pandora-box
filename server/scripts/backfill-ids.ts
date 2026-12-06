const HELP = `Rewrite row ids to UUIDv7.

Stop the API first: the script and the server must not write at the same time. Run it from the
repo root with DATABASE_URL, OMDB_URL and IMAGE_DIR pointing at the data volume.

  bun run db:backfill-ids          report only; nothing is written
  bun run db:backfill-ids --yes    rewrite ids, references and poster files

Ids and their references move in one transaction. Posters are copied under the new id and the old
files are dropped afterwards. Already-v7 rows are skipped, so a rerun is a no-op; run it again
after restoring a backup taken before the migration. Session ids stay, so nobody is logged out.`

const flags = new Set(process.argv.slice(2))
const allowed = new Set(['--yes', '--dry-run', '--help', '-h'])
const unknown = [...flags].filter((flag) => !allowed.has(flag))

if (flags.has('--help') || flags.has('-h')) {
  console.log(HELP)
  process.exit(0)
}

if (unknown.length) {
  console.error(`Unknown option: ${unknown.join(', ')}\n\n${HELP}`)
  process.exit(1)
}

if (flags.has('--yes') && flags.has('--dry-run')) {
  console.error('--yes and --dry-run contradict each other.')
  process.exit(1)
}

// Imported after the flags so `--help` works without a database or an env file.
const { backfillIds } = await import('@server/app/backfill-ids')
const { idBackfillRepository, posterRepository } = await import('@server/infra')
const { newId } = await import('@server/shared')

const report = await backfillIds(
  { store: idBackfillRepository, posters: posterRepository, newId },
  { write: flags.has('--yes') },
)

const rows: [string, number][] = [
  ['users', report.changed.users],
  ['sessions', report.changed.sessions],
  ['movies', report.changed.movies],
  ['series', report.changed.series],
  ['games', report.changed.games],
  ['movie views', report.changed.movieViews],
  ['series views', report.changed.seriesViews],
]
const changed = rows.reduce((sum, [, count]) => sum + count, 0)

if (report.warnings.length > 0) {
  console.log('Warnings:')
  for (const warning of report.warnings) {
    console.log(`  ! ${warning}`)
  }
  console.log('')
}

if (changed === 0) {
  console.log('Every id is already UUIDv7; nothing to do.')
  process.exit(0)
}

console.log(`${report.write ? 'Rewrote' : 'Would rewrite'}:`)
for (const [label, count] of rows) {
  console.log(`  ${label.padEnd(13)} ${count}`)
}
console.log(`  ${'posters'.padEnd(13)} ${report.posters.moves} to move, ${report.posters.missing} missing`)

if (report.posters.copied > 0) {
  console.log(`  ${'copied'.padEnd(13)} ${report.posters.copied}`)
}

if (report.write) {
  console.log('\nDone. The API can start again.')
} else {
  console.log('\nDry run: nothing was written. Rerun with --yes to write.')
}

export {}
