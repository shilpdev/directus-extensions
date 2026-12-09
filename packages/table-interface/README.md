# @shilp.dev/directus-table-interface

An **interface** that edits a JSON field as a table. Each row is an object and each column is one of its keys, so editors fill in a grid instead of writing JSON by hand.

Every column is set up like a Directus field: it has a type, an interface for that type (Input, Datetime, Dropdown, Tags...) and that interface's own options. A date column gets the date picker, a dropdown column gets its choices, and so on. A Raw JSON view is one click away for bulk edits.

## Requirements

- Directus 11 or newer.

## Install

In your Directus project:

```bash
npm install @shilp.dev/directus-table-interface
```

Then restart Directus. With Docker, add the package to your image (e.g. `RUN pnpm install @shilp.dev/directus-table-interface` in a Dockerfile based on `directus/directus`).

To install it by hand, copy `package.json` and the built `dist` folder to `extensions/directus-table-interface` and restart Directus.

It is an app-only extension with no server-side code, and it needs no environment variables.

## Usage

1. In **Settings > Data Model**, open a collection and create a field of type **JSON** (or open an existing JSON field).
2. Pick the **JSON Table** interface. It is in the **Other** group, or search for "table".
3. Add the columns in the interface options (see below) and save.

An existing JSON field that uses the Code interface can be switched to JSON Table. Its data stays as it is, as long as it is an array of objects.

## Options

| Option | Description |
| --- | --- |
| Columns | The table's columns, see below. Leave empty to use the keys found in the data, with types guessed from the values. |
| Add Row Label | Text of the add row button. Default: `Add row`. |
| Raw JSON Toggle | Shows a button to switch between the table and the raw JSON. Default: on. |

Each column has:

| Setting | Description |
| --- | --- |
| Key | The key in the row object, e.g. `start_date`. |
| Label | The column heading. Empty = the key. |
| Type | String, Text, Integer, Big Integer, Float, Decimal, Boolean, Date, Date & Time, Time, Timestamp, JSON, CSV or UUID. |
| Interface | One of the Directus interfaces that support the type. Changing the type clears it. Empty = a default for the type: Datetime for dates, Toggle for Boolean, Tags for CSV, Code for JSON, Input for the rest. |
| Interface Options | That interface's own settings, the same panel as on a regular field: date format, dropdown choices, min and max, etc. |
| Column Width | In pixels. Default: `180`. |

## Value

The field stores an array of row objects. With the columns `name` (String), `start_date` (Date) and `active` (Boolean):

```json
[
  { "name": "Basic", "start_date": "2026-01-01", "active": true },
  { "name": "Pro", "start_date": "2026-03-15", "active": false }
]
```

- Each row holds the value that the column's interface writes, e.g. a number for Integer, `"YYYY-MM-DD"` for Date and an array for CSV with Tags.
- A new row starts with `false` for Boolean columns and `null` for the others.
- Rows can be added, removed and moved up or down.
- An empty table is saved as `null`, so a required field needs at least one row.
- Keys in the data that have no column are kept as they are: they are only hidden in the table.

## Raw JSON

The Raw JSON button opens the value in the Directus code editor. It is saved only while it is valid JSON and an array of objects; otherwise an error is shown and the last valid value stays. You can switch back to the table once the error is fixed.

## Limitations

- Relational types and interfaces (many-to-one, files, etc.) are not available: a value inside a JSON field has no relation to load related items from.
- Hash is not available, and UUID is stored as plain text: Directus hashes values and generates UUIDs on the server only for real fields, not for values inside JSON.
- Columns with the same key are shown once, with a warning. Give each column its own key.
- Values inside the JSON are not validated on the server. The column settings only shape the editor, so data written through the API can hold any value.

## Older column settings

Columns made with an early build of this extension (types Text, Number, Boolean and Select with a choices list) keep working. In the column editor, old Select columns show as "Select (old)" with their choices. To use the new setup, switch the type to String and the interface to Dropdown, then set the choices in Interface Options.
