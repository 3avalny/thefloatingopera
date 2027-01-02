"""Build an owner-only search projection in memory from a trusted snapshot."""
import sqlite3
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

VOICES = ('Soprano','Mezzo-soprano','Contralto','Countertenor','Tenor','Baritone','Bass-baritone','Bass')
SPECIALTIES = {
    'piano': ('Piano & Vocal Coaching', {'Répétiteur':'Répétiteur','Pianist':'Accompanist','Vocal Coach':'Vocal coach'}),
    'conducting': ('Conducting', {'Opera Conductor':'Opera conductor','Assistant Conductor':'Opera conductor','Chorus Master':'Opera chorus master'}),
}

def parts(tags, specialization):
    scope = tags.get('voice_scope',set())
    if scope == {'all'}:
        voices = set(VOICES)
    elif scope == {'specified'}:
        voices = tags.get('voice',set())
    else:
        return {}
    sections = tags.get('ensemble',set()) or {'Unspecified'}
    if sections == {'Solo','Chorus'} and specialization == 'Soprano / Tenor / Baritone / SATB chorus':
        groups = {'solo':voices & {'Soprano','Tenor','Baritone'},
                  'chorus':voices & {'Soprano','Alto','Tenor','Bass'}}
    elif len(sections) == 1:
        groups = {next(iter(sections)).lower():voices}
    else:
        return {}
    result = {}
    for section, group in groups.items():
        matches = group.intersection(VOICES)
        if section == 'chorus' and 'Alto' in group:
            matches.update(VOICES[1:4])
        if matches:
            result[section] = sorted(matches)
    return result

def project(row, tags):
    url = urlsplit(row['official_url'] or '')
    if url.scheme != 'https' or not url.hostname or url.username or url.password:
        raise ValueError('Invalid listing URL')
    kinds = tags.get('type',set())
    if len(kinds)!=1:
        raise ValueError('Ambiguous category')
    kind = next(iter(kinds))
    roles = tags.get('role',set())
    match = {}
    if 'Singing' in roles:
        match['singing'] = parts(tags,row['specialization'])
    for key,(label,mapping) in SPECIALTIES.items():
        if label in roles:
            values = sorted({mapping[x] for x in tags.get('specialty',set()) if x in mapping})
            if values:
                match[key] = {'unspecified':values}
    return dict(id=row['id'],title=row['title'],company=row['organisation_name'],
        city=row['city'],country=row['country'],source=row['official_url'],
        description=row['description_en'] or '',pay=row['compensation'] or 'Not stated',
        specialization=row['specialization'],match=match,
        type='Residencies' if kind=='Residencies & Fellowships' else kind,
        deadline=date.fromisoformat(row['deadline_date']).isoformat(),
        published=date.fromisoformat(row['published_on']).isoformat() if row['published_on'] else None)

def snapshot(path, day):
    src = sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro',uri=True)
    db = sqlite3.connect(':memory:')
    try:
        src.backup(db)
        db.row_factory = sqlite3.Row
        if db.execute('UPDATE audit_clock SET as_of=?',(day.isoformat(),)).rowcount != 1:
            raise ValueError('Invalid clock')
        db.execute('PRAGMA query_only=ON')
        records = {}
        for row in db.execute("""SELECT * FROM search_preview p WHERE status='open_verified'
            AND deadline_date>? AND NOT EXISTS (SELECT 1 FROM review_queue q
            WHERE q.id=p.id AND q.reason IN ('internal','restricted','possible_duplicate'))
            ORDER BY deadline_date,id""",(day.isoformat(),)):
            key = row['id']
            if not key or key in records:
                raise ValueError('Invalid listing ID')
            tags = {}
            for facet,value in db.execute('SELECT facet,value FROM search_tags WHERE opportunity_id=?',(key,)):
                tags.setdefault(facet,set()).add(value)
            item = project(row,tags)
            if any(item['match'].values()):
                records[key] = item
        return list(records.values())
    finally:
        db.close()
        src.close()
