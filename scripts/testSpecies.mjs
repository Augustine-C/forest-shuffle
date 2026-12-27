import assert from 'node:assert/strict';
import definitions from '../server/src/game/data/speciesData.json' with { type: 'json' };
import { cardCatalog } from '../client/src/data/cardCatalog.ts';
import { speciesLabel, translateSpeciesName } from '../client/src/data/cardTranslations.zh-CN.ts';
import { matchesSpecies, speciesKey } from '../client/src/data/species.ts';
import { keyOf } from '../client/src/components/forest/composition.ts';

const keys = new Set();
let aliases = 0;
for (const card of cardCatalog) {
  for (const { name, speciesData } of card.species) {
    const key = keyOf(name);
    keys.add(key);
    assert.equal(speciesKey(name), key);
    assert.equal(speciesData, definitions[key]);
    const english = speciesLabel(name, false);
    const chinese = speciesLabel(name, true);
    assert.match(chinese, /\p{Script=Han}/u, name);
    if (name !== speciesData.name) aliases++;
    for (const term of [name, key, speciesData.name, english, chinese]) {
      assert.equal(translateSpeciesName(term), chinese);
      assert.equal(speciesLabel(term, false), english);
      assert.ok(matchesSpecies(name, term), name + ' should match ' + term);
    }
  }
}
assert.deepEqual(keys, new Set(Object.keys(definitions)));
assert.equal(speciesLabel('Beehive', false), 'Bee Swarm');
assert.equal(speciesLabel('Urtica', true), '大荨麻');
assert.equal(speciesLabel('Marmota Marmota', false), 'Alpine Marmot');
assert.equal(speciesLabel('Marmota marmota', true), '阿尔卑斯旱獭');
assert.equal(speciesKey('Squeaker Edge'), 'SqueakerEdge');
assert.equal(speciesKey('Squeaker'), 'Squeaker');
assert.equal(speciesLabel('Sapling', true), '树苗');
assert.equal(speciesLabel('Unknown species', true), 'Unknown species');
assert.ok(matchesSpecies('Bechsteinsbat', 'Bechstein’s BAT'));
assert.ok(matchesSpecies('Urtica', ' 荨麻 '));
assert.ok(matchesSpecies('Digitalis', 'foxglove'));
assert.ok(!matchesSpecies('Beehive', '???'));
assert.ok(!matchesSpecies('Sapling', '地图蝶'));
console.log('Checked bilingual labels and lookup for ' + keys.size + ' species including ' + aliases + ' aliased card faces.');
