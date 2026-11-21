import type { GameProvider } from '@server/domain'
import { env } from '@server/infra/env'
import { rawgGameProvider } from './rawg-game-provider'

/** `null` when no RAWG key is configured; the controller answers 503 and the env test stays here. */
export const gameCatalog: GameProvider | null = env.RAWG_IO_API_KEY ? rawgGameProvider : null
