# NQT delivery directory

The server-side table in packages/uam-neon/pin-data.ts contains 19,586 distinct PINs. It is a gzip-compressed JSON array with PIN, state, district, latitude and longitude. Only the state/district list is imported into the form. Coordinates are approximate means of the available post-office locations. PINs shared by multiple districts have separate rows. For 100 PINs without any state/district metadata the submitted pair is validated against the district list only. Missing coordinates allow an exact PIN match but no inferred distance.

The source snapshot is the India Post office data distributed with [india-pincode 2.5.9](https://www.npmjs.com/package/india-pincode/v/2.5.9). No package code is executed. To refresh the table, extract data/pincodes.json.gz from the verified package archive and run `node generate-postal.mjs /path/to/pincodes.json.gz`. Review changes to district names, update coverage tests and rebuild the API bundles before committing. This is a snapshot, not a live postal service.

## Deployment and permissions

The Vercel pilot can run without schema changes. `node setup-nqt-postal.cjs` optionally upserts a reporting copy into uam.postal_directory in the configured Neon Development database using the local migration credential. This does not modify runtime grants on recipient records. No secrets belong in Git.

The existing recipients.address field stores the full address. The state-qualified district key preserves the original Kerala keys and prevents collisions outside Kerala. New delivery records store a readable PIN and translation label in recipients.area. Existing area values remain intact. The API separates the language and removes the PIN from lists without Q11. Q11 allows display of the stored street address only when the runtime role also has SELECT on recipients.address. The original 0161 development grant permits inserting addresses but does not itself permit reading them.

Stockists created through the form have their PIN at the end of locality. Existing stockists can use an address PIN where the role can read it. Assignment sorts eligible stocked locations by approximate straight-line distance, falling back to district and name. A missing PIN cannot be ranked geographically. Manual selection, district restrictions, and cross-district confirmation still apply. Quantities are total copies, not language-specific inventory.
