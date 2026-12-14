# @shilp.dev/directus-slug-generator

A Directus **flow operation** that generates a slug from a template of an item's fields (e.g. `{{title}}` or `{{title}} {{city}}`) and writes it to another field (e.g. `slug`).

- With an **Event Hook** trigger of type **Filter (Blocking)**, the slug is added to the data before the item is saved, on create and on update.
- With a **Manual** trigger, the slugs of the items selected in the list or item page are generated and saved.

`"India's Got Latent"` → `indias-got-latent`, `"Café & Bar"` → `cafe-and-bar`, `"F.I.R."` → `fir`.

## Requirements

- Directus 11 or newer.

## Install

In your Directus project:

```bash
npm install @shilp.dev/directus-slug-generator
```

Then restart Directus. With Docker, add the package to your image (e.g. `RUN pnpm install @shilp.dev/directus-slug-generator` in a Dockerfile based on `directus/directus`).

To install it by hand, copy `package.json` and the built `dist` folder to `extensions/directus-slug-generator` and restart Directus.

This operation has a server-side part (it reads and updates items), so it isn't sandboxed. The Directus Marketplace only lists such extensions when `MARKETPLACE_TRUST=all` is set; installing from npm works either way. It needs no environment variables.

## Options

| Option | Description |
| --- | --- |
| Source collection | The collection whose items get a slug. Lists the collections of the flow's trigger, or every collection when the trigger has none. |
| Template | The text the slug is generated from, in the Directus display template syntax: pick fields of the collection and of related items, or type it, e.g. `{{title}} {{city.name}}`. Fixed text is allowed (`{{title}} in {{city}}`), but at least one field is required. |
| Destination field | The field the slug is written to. It can't be used in the template. |
| When a template field changes | Off (default): a slug is only generated when the destination field is empty, so links to existing items keep working. On: the slug is regenerated whenever a field of the template changes. |
| Duplicates | On (default): adds `-2`, `-3` … when another item already has the slug. Off: duplicates are allowed. |

### Template fields

- Fields of the collection itself (`{{title}}`) and of related items, through as many relations as needed:
  - many-to-one: `{{city.name}}`, `{{city.country.code}}`,
  - one-to-many and many-to-many (through the junction collection): `{{tags.tags_id.name}}` adds the value of every related item, so tags Food and Travel give `food-travel`.
- Many-to-any relations are not supported.
- Values are read from the data being saved where it has them, including related items created, changed or removed in the same save, and from the saved items otherwise. Related items are read with full access, whatever the permissions of the user who saves.
- A slug is only regenerated when a field of the item itself changes (for `{{city.name}}`, when the item's `city` changes). Renaming the city doesn't change the slugs of the items that point to it; run a Manual flow for that.
- Any field that holds a value: text, numbers, booleans and dates (as ISO text). Each value is trimmed before the template is filled in. JSON values, and fields without a value or with spaces only, render as nothing.
- Fields with no value yet when the item is created, such as an auto-increment `{{id}}`, render as nothing.
- When none of the template's fields has a value, no slug is generated.

### How the template is saved

Directus fills in every `{{ … }}` in an operation's options with the flow's data before the operation runs, so a template saved as `{{title}}` would arrive empty. The options form shows the template as `{{title}}` but saves it as `[[title]]`, which Directus leaves alone. When you create or edit the operation through the API instead of the form, save it that way:

```json
{ "source_collection": "articles", "template": "[[title]] [[city.name]]", "destination_field": "slug" }
```

### Destination field

Only `string` and `text` fields can be used. Primary keys, relations (foreign keys) and fields that Directus fills in itself (`uuid`, `hash`, `conceal`, user and role created/updated) are left out; the options form lists the fields it left out and why.

When the destination field has no unique constraint, the form suggests turning on **Unique** on it, so duplicates can't be saved by other means either.

## Flow setup

### Before save (Event Hook)

1. Create a flow with an **Event Hook** trigger.
2. Type: **Filter (Blocking)**. Scope: `items.create` and `items.update`. Collections: the collections that need slugs.
3. Add a **Slug Generator** operation and pick the collection and fields.

The options form warns when the trigger is not set up this way.

The operation returns the payload with the slug added, and Directus saves that payload. Make it the **last** operation of the flow, or make sure the operations after it pass its result on.

### Selected items (Manual)

1. Create a flow with a **Manual** trigger on the collections that need slugs.
2. Add a **Slug Generator** operation and pick the collection and fields.

Run it from the list page (selected items) or from the item page. Optionally, add a boolean field named `regenerate` to the trigger's confirmation dialog: its value overrides the "When a template field changes" option for that run.

The slugs are saved one item after the other through the items service, so permissions, revisions and other flows and hooks apply. The operation returns:

```json
{
  "collection": "articles",
  "updated": 12,
  "unchanged": 3,
  "skipped": [{ "key": 7, "reason": "title, city are empty" }]
}
```

### Several collections in one flow

Chain one Slug Generator operation per collection in the same flow. Each operation only acts on items of its own collection and passes the data on untouched for the others, so changes made earlier in the chain are kept.

## How slugs are made

- Lowercase, words joined by `-`, no leading or trailing `-`.
- Accents are removed from Latin letters (`é` → `e`). Letters of other scripts, such as Devanagari, are kept as they are.
- `&` becomes `and`. Apostrophes, quotes and dots join the letters around them instead of splitting words.
- The slug is cut to the destination column's maximum length, including the `-2` suffix.

### On create and update

- A slug typed in by hand always wins: it is only cleaned up. If nothing usable is left, the template is used instead.
- On update, a slug is generated when a field of the template changes (see the "When a template field changes" option) or when the destination field is cleared. Template fields that are not in the update are read from the saved item.
- An update of several items at once is skipped when Duplicates is on, as several items cannot share one slug. With Duplicates off, it is only handled when the update holds every field of the template, and the template uses no one-to-many or many-to-many relation.

## Errors

The operation fails, and so does the save with a filter trigger, when:

- the collection or one of the fields doesn't exist,
- the template uses no field, the destination field, a field that doesn't exist or a many-to-any relation,
- the destination field is not set or can't be used (see Options).
