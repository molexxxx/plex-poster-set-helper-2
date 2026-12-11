import { describe, it, expect } from 'vitest'
import {
  canonicalMediuxUrl, isMediuxHost, mediuxAssetId, mediuxAssetUrl, mediuxCreatorUrl, mediuxSetUrl, mediuxThumbUrl, parseMediuxLink,
} from '../../electron/scrapers/mediux/mediuxSite'
import { classifyUrl } from '../../electron/scrapers/urlSource'

const ID = '1e7ddb37-b9df-47c4-93d2-a4bb07ee4261'

describe('parseMediuxLink', () =>
{
  it('reads every page the app uses, at the current and former address', () =>
  {
    expect(parseMediuxLink('https://mediux.io/sets/38957')).toEqual({ kind: 'set', id: '38957' })
    expect(parseMediuxLink('https://mediux.pro/sets/38957')).toEqual({ kind: 'set', id: '38957' })
    expect(parseMediuxLink('mediux.pro/boxsets/2007')).toEqual({ kind: 'boxset', id: '2007' })
    expect(parseMediuxLink('http://www.mediux.io/shows/1396/')).toEqual({ kind: 'show', id: '1396' })
    expect(parseMediuxLink('https://mediux.io/movies/603?tab=sets#top')).toEqual({ kind: 'movie', id: '603' })
    expect(parseMediuxLink('https://mediux.io/collections/2344')).toEqual({ kind: 'collection', id: '2344' })
  })

  it('reads the kind from a typed set link', () =>
  {
    expect(parseMediuxLink('https://mediux.io/show-set/17295')).toEqual({ kind: 'set', id: '17295', setKind: 'showSet' })
    expect(parseMediuxLink('https://mediux.io/movie-set/28860')).toEqual({ kind: 'set', id: '28860', setKind: 'movieSet' })
    expect(parseMediuxLink('https://mediux.io/collection-set/53526')).toEqual({ kind: 'set', id: '53526', setKind: 'collectionSet' })
  })

  it('reads creator pages in both forms, lowercased', () =>
  {
    expect(parseMediuxLink('https://mediux.pro/user/WillTong93/sets')).toEqual({ kind: 'creator', username: 'willtong93' })
    expect(parseMediuxLink('https://mediux.io/users/willtong93')).toEqual({ kind: 'creator', username: 'willtong93' })
    expect(parseMediuxLink('https://mediux.pro/user/a%20b/sets')).toBeNull()
  })

  it('refuses other hosts, credentials, ports, and pages the app does not read', () =>
  {
    for (const url of [
      'https://evil.example/?mediux.io/sets/1',
      'https://mediux.io.evil.example/sets/1',
      'https://mediux.pro@169.254.169.254/sets/1',
      'https://user:pass@mediux.io/sets/1',
      'https://mediux.io:8443/sets/1',
      'https://api.mediux.io/sets/1',
      'https://mediux.io/sets/abc',
      'https://mediux.io/sets',
      'https://mediux.io/account',
      'https://mediux.io/loadouts/4',
      'not a url at all %%',
    ])
    {
      expect(parseMediuxLink(url), url).toBeNull()
    }
  })
})

describe('MediUX addresses', () =>
{
  it('rewrites a former link to the same page on mediux.io', () =>
  {
    expect(canonicalMediuxUrl('https://mediux.pro/sets/12')).toBe('https://mediux.io/sets/12')
    expect(canonicalMediuxUrl('mediux.pro/boxsets/7/')).toBe('https://mediux.io/boxsets/7')
    expect(canonicalMediuxUrl('https://mediux.pro/user/Alice/sets')).toBe('https://mediux.io/users/alice')
    expect(canonicalMediuxUrl('https://mediux.io/show-set/5')).toBe('https://mediux.io/sets/5')
    expect(canonicalMediuxUrl('https://theposterdb.com/set/12')).toBeNull()
  })

  it('builds set, creator, and image addresses', () =>
  {
    expect(mediuxSetUrl(5)).toBe('https://mediux.io/sets/5')
    expect(mediuxCreatorUrl(' Alice ')).toBe('https://mediux.io/users/alice')
    expect(mediuxAssetUrl(ID.toUpperCase(), 'PNG')).toBe(`https://img.mediux.io/assets/original/${ID}.png`)
    expect(mediuxThumbUrl(ID)).toBe(`https://img.mediux.io/assets/w300/${ID}.avif`)
    expect(mediuxAssetUrl('../../etc/passwd', 'png')).toBeNull()
    expect(mediuxAssetUrl(ID, 'png?x=1')).toBeNull()
  })

  it('reads the artwork id from the current and former image addresses', () =>
  {
    expect(mediuxAssetId(`https://api.mediux.pro/assets/${ID}`)).toBe(ID)
    expect(mediuxAssetId(`https://api.mediux.pro/assets/${ID}?width=300&quality=80&format=webp`)).toBe(ID)
    expect(mediuxAssetId(`https://img.mediux.io/assets/original/${ID}.png`)).toBe(ID)
    expect(mediuxAssetId(`https://img.mediux.io/assets/w300/${ID}.avif`)).toBe(ID)
    expect(mediuxAssetId(`https://img.mediux.io/users/w92/${ID}.avif`)).toBeNull()
    expect(mediuxAssetId('https://theposterdb.com/api/assets/289863')).toBeNull()
  })

  it('classifies links from either address as MediUX', () =>
  {
    expect(isMediuxHost('mediux.io')).toBe(true)
    expect(isMediuxHost('www.mediux.pro')).toBe(true)
    expect(isMediuxHost('notmediux.io')).toBe(false)
    expect(classifyUrl('https://mediux.io/sets/1')).toBe('mediux')
    expect(classifyUrl('https://mediux.pro/sets/1')).toBe('mediux')
    expect(classifyUrl('https://mediux.io.evil.example/sets/1')).toBe('unknown')
  })
})
