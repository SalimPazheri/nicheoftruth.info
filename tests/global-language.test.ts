import {test} from 'node:test';
import assert from 'node:assert/strict';
import {translate} from '../apps/uam-web/src/locale.ts';
import {permissionGroups} from '../integrations/niche-of-truth/permission-catalog.ts';

for (const language of ['ml','ar','hi'] as const) {
  test(language + ' covers navigation, workflows and every permission', () => {
    const labels = ['Menu','Home','Back','View Quran Requests','Confirm Quran Delivery',
      'Edit Quran request','Postal address sticker','Print address sticker','Create Stockist',
      'Transfer Stock','Create Event','Confirm Event Distribution','Pending Deliveries',
      'Role permissions','Request notifications','SUBMITTED','BY_POST','NO_STOCK',
      ...permissionGroups.flatMap(group=>[group.name,...group.items.map(item=>item.label)])];
    const missing = labels.filter(label=>translate(language,label)===label);
    assert.deepEqual(missing,[]);
    assert.equal(translate(language,'NQT-12345'),'NQT-12345');
    assert.equal(translate(language,'ASSIGNED'),translate(language,'Assigned'));
    for (const label of labels) assert.equal(translate('en',label),label);
  });
}
