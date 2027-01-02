export type PlayerId = `player-${string}`
export type PlayerSnapshotId = `ps-${string}`
export type ClubId = `club-${string}`
export type ClubSnapshotId = `cs-${string}`
export type CountryId = `country-${string}`
export type SeasonId = `season-${string}`
export type CompetitionId = `competition-${string}`
export type DatabaseSnapshotId = `snapshot-${string}`
export type RegistrationId = `reg-${string}`

export type VerificationStatus = 'VERIFIED' | 'PARTIAL' | 'UNVERIFIED' | 'TEST_FIXTURE'
/** Происхождение факта и уровень его проверки на дату получения. */
export interface SourceMetadata {
  readonly sourceName: string
  readonly sourceUrl?: string
  readonly retrievedAt?: string
  readonly effectiveDate?: string
  readonly verificationStatus: VerificationStatus
  readonly notes?: string
}

interface NamedEntity {
  readonly localizedNames?: Readonly<Record<string, string>>
  readonly externalIds?: Readonly<Record<string, string>>
  readonly sourceMetadata?: SourceMetadata
}

/** Футбольная страна с собственным идентификатором и кодами ассоциаций. */
export interface Country extends NamedEntity {
  readonly id: CountryId
  readonly name: string
  readonly isoCode?: string
  readonly fifaCode?: string
  readonly continent: string
  readonly flagAssetId?: string
}

/** Постоянные сведения об игроке без привязки к сезону и клубу. */
export interface PlayerIdentity extends NamedEntity {
  readonly id: PlayerId
  readonly firstName: string
  readonly lastName: string
  readonly fullName: string
  readonly displayName: string
  readonly preferredName?: string
  /** Отдельные подписи для маркера на поле и текстового комментария. */
  readonly shortName?: string
  readonly commentaryName?: string
  readonly birthDate?: string
  readonly birthPlace?: string
  readonly birthCountryId?: CountryId
  readonly nationalities: readonly CountryId[]
  readonly internationalAssociationId?: CountryId
  readonly photoAssetId?: string
}

/** Идентичность клуба, сохраняемая при смене названия или состава. */
export interface ClubIdentity extends NamedEntity {
  readonly id: ClubId
  readonly name: string
  readonly fullName?: string
  readonly shortName?: string
  readonly abbreviation: string
  readonly countryId: CountryId
  readonly associationId?: CountryId
  readonly city?: string
  readonly foundedYear?: number
  readonly stadiumId?: string
  readonly crestAssetId?: string
  readonly primaryColor?: string
  readonly secondaryColor?: string
}

export const competitionTypes = [
  'NATIONAL_LEAGUE',
  'NATIONAL_CUP',
  'NATIONAL_SUPER_CUP',
  'CONTINENTAL_CUP',
  'INTERNATIONAL_TOURNAMENT',
  'FRIENDLY',
  'CUSTOM_TOURNAMENT',
] as const
export type CompetitionType = (typeof competitionTypes)[number]

/** Постоянная запись соревнования без сезонных правил. */
export interface Competition extends NamedEntity {
  readonly id: CompetitionId
  readonly name: string
  readonly shortName?: string
  readonly countryId?: CountryId
  readonly continent?: string
  readonly type: CompetitionType
  readonly tier?: number
  readonly logoAssetId?: string
}
