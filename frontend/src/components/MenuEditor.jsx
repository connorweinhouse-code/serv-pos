import { useCallback, useEffect, useState } from "react";
import {
  addCategory,
  addMenuItem,
  addModifier,
  getFullMenu,
  moveCategory,
  updateCategory,
  updateMenuItem,
  updateModifier,
} from "../api.js";
import { useMenu } from "../menuStore.js";
import { formatPrice } from "../utils.js";
import {
  PRICE_HINT,
  RowError,
  inputClass,
  parsePrice,
  plainButton,
  priceText,
  removeButton,
  saveButton,
  sectionTitle,
  useAction,
} from "./managerUi.jsx";
import { ErrorMessage, Loading, cardClass } from "./ui.jsx";

// The "Menu" tab of the manager view: categories (add, rename, reorder, archive),
// their items (add, edit name / category / price / description, archive) and each
// item's options (add, edit name / price, archive).
//
// Archive, never delete: an archived row disappears from the server app but stays
// in the database, because past orders point at it. Order items also keep the
// price they were sold at, so editing a price never changes an old order.

export default function MenuEditor() {
  // The server app's menu (live): it changes whenever anyone edits the menu or the
  // kitchen 86's an item, which is our cue to reload the full one below.
  const { data: liveMenu } = useMenu();
  const [menu, setMenu] = useState(null); // full menu, archived rows included
  const [error, setError] = useState(null);
  // Which item editor is open: an item id, or "new:<categoryId>" for a new item.
  const [open, setOpen] = useState(null);

  const reload = useCallback(async () => {
    try {
      setMenu(await getFullMenu());
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload, liveMenu]);

  if (!menu) return error ? <ErrorMessage error={error} onRetry={reload} /> : <Loading />;

  const active = menu.filter((c) => !c.archived);
  const archived = menu.filter((c) => c.archived);

  return (
    <>
      <p className="mb-4 text-ink-soft">
        Archived items disappear from the server app but stay in the database, so past orders keep their items and
        prices. Restore them any time.
      </p>
      {error && <ErrorMessage error={error} onRetry={reload} />}

      <div className="grid gap-6">
        {active.map((category, index) => (
          <CategoryCard
            key={category.id}
            category={category}
            first={index === 0}
            last={index === active.length - 1}
            categories={active}
            open={open}
            setOpen={setOpen}
            reload={reload}
          />
        ))}
      </div>

      <AddCategoryForm reload={reload} />

      {archived.length > 0 && (
        <section className="mt-10">
          <h2 className={sectionTitle}>Archived categories</h2>
          <ul className="grid gap-2">
            {archived.map((category) => (
              <ArchivedRow
                key={category.id}
                label={`${category.category} (${category.items.length} item${category.items.length === 1 ? "" : "s"})`}
                restore={() => updateCategory(category.id, { archived: false })}
                reload={reload}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function CategoryCard({ category, first, last, categories, open, setOpen, reload }) {
  const items = category.items.filter((item) => !item.archived);
  const archivedItems = category.items.filter((item) => item.archived);
  const close = () => setOpen(null);

  return (
    <section className={`p-3 ${cardClass}`}>
      {/* The key includes the name, so a rename from another device resets the input. */}
      <CategoryHeader key={`${category.id}:${category.category}`} category={category} first={first} last={last} reload={reload} />

      <ul className="mt-3 grid gap-2">
        {items.map((item) => (
          <li key={item.id}>
            {open === item.id ? (
              <ItemEditor item={item} categories={categories} onClose={close} setOpen={setOpen} reload={reload} />
            ) : (
              <ItemRow item={item} onEdit={() => setOpen(item.id)} />
            )}
          </li>
        ))}
        {items.length === 0 && <li className="px-1 text-ink-soft">No items yet.</li>}
      </ul>

      {open === `new:${category.id}` ? (
        <div className="mt-2">
          <ItemEditor
            categoryId={category.id}
            categories={categories}
            onClose={close}
            setOpen={setOpen}
            reload={reload}
          />
        </div>
      ) : (
        <button onClick={() => setOpen(`new:${category.id}`)} className={`mt-2 w-full ${plainButton}`}>
          + Add item to {category.category}
        </button>
      )}

      {archivedItems.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-sm font-bold uppercase tracking-widest text-ink-soft">Archived items</h3>
          <ul className="grid gap-2">
            {archivedItems.map((item) => (
              <ArchivedRow
                key={item.id}
                label={`${item.name} · ${formatPrice(item.price_cents)}`}
                restore={() => updateMenuItem(item.id, { archived: false })}
                reload={reload}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function CategoryHeader({ category, first, last, reload }) {
  const [name, setName] = useState(category.category);
  const { busy, error, run } = useAction();
  const changed = name.trim() !== category.category;

  const act = (action) => run(async () => {
    await action();
    await reload();
  });

  function archive() {
    if (
      window.confirm(
        `Archive ${category.category}? It and its items disappear from the server app. Past orders keep them, and you can restore it.`
      )
    ) {
      act(() => updateCategory(category.id, { archived: true }));
    }
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          aria-label="Category name"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          className={`flex-1 font-display text-2xl font-black uppercase ${inputClass}`}
        />
        {changed && (
          <button
            onClick={() => (name.trim() ? act(() => updateCategory(category.id, { name: name.trim() })) : null)}
            disabled={busy || !name.trim()}
            className={saveButton}
          >
            Save
          </button>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <button
          aria-label={`Move ${category.category} up`}
          onClick={() => act(() => moveCategory(category.id, "up"))}
          disabled={busy || first}
          className={`w-12 px-0 ${plainButton}`}
        >
          ↑
        </button>
        <button
          aria-label={`Move ${category.category} down`}
          onClick={() => act(() => moveCategory(category.id, "down"))}
          disabled={busy || last}
          className={`w-12 px-0 ${plainButton}`}
        >
          ↓
        </button>
        <div className="flex-1" />
        <button onClick={archive} disabled={busy} className={removeButton}>
          Archive
        </button>
      </div>
      <RowError message={!name.trim() && changed ? "Category name is required" : error} />
    </div>
  );
}

function ItemRow({ item, onEdit }) {
  const optionCount = item.modifiers.filter((m) => !m.archived).length;
  return (
    <button
      onClick={onEdit}
      className="flex w-full items-start justify-between gap-3 rounded-xl border border-line bg-paper/60 p-3 text-left active:bg-paper"
    >
      <span className="min-w-0">
        <span className="block text-lg font-bold">{item.name}</span>
        {item.description && <span className="block truncate text-sm text-ink-soft">{item.description}</span>}
        <span className="mt-1 flex flex-wrap gap-2 text-sm font-bold text-ink-soft">
          {optionCount > 0 && <span>{optionCount} option{optionCount === 1 ? "" : "s"}</span>}
          {!item.available && (
            <span className="rounded-full bg-soldout px-2 text-xs uppercase leading-5 text-white">86'd</span>
          )}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="text-lg font-bold tabular-nums">{formatPrice(item.price_cents)}</span>
        <span className="text-sm font-bold text-accent-strong">Edit</span>
      </span>
    </button>
  );
}

// Add a new item (no `item`) or edit an existing one, including its options.
function ItemEditor({ item, categoryId, categories, onClose, setOpen, reload }) {
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState(item?.category_id ?? categoryId);
  const [price, setPrice] = useState(item ? priceText(item.price_cents) : "");
  const [description, setDescription] = useState(item?.description ?? "");
  const { busy, error, setError, run } = useAction();

  async function save(e) {
    e.preventDefault();
    const priceCents = parsePrice(price);
    if (!name.trim()) return setError("Item name is required");
    if (priceCents === null) return setError(PRICE_HINT);
    const fields = {
      name: name.trim(),
      category_id: Number(category),
      price_cents: priceCents,
      description: description.trim() || null,
    };
    await run(async () => {
      if (item) {
        await updateMenuItem(item.id, fields);
        onClose();
      } else {
        const created = await addMenuItem(fields);
        setOpen(created.id); // stay open on the new item, so options can be added next
      }
      await reload();
    });
  }

  function archive() {
    if (window.confirm(`Archive ${item.name}? It disappears from the server app; past orders keep it.`)) {
      run(async () => {
        await updateMenuItem(item.id, { archived: true });
        onClose();
        await reload();
      });
    }
  }

  const label = "mb-1 block text-sm font-bold uppercase tracking-widest text-ink-soft";

  return (
    <div className="rounded-xl border-2 border-accent bg-card p-3">
      <form onSubmit={save} className="grid gap-3">
        <h3 className="font-bold text-accent-strong">{item ? `Edit ${item.name}` : "New item"}</h3>
        <label>
          <span className={label}>Name</span>
          <input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            disabled={busy}
            className={`w-full ${inputClass}`}
          />
        </label>
        <div className="flex gap-3">
          <label className="flex-1">
            <span className={label}>Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={busy}
              className={`w-full ${inputClass}`}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.category}
                </option>
              ))}
            </select>
          </label>
          <label className="w-32">
            <span className={label}>Price $</span>
            <input
              value={price}
              inputMode="decimal"
              placeholder="0.00"
              onChange={(e) => setPrice(e.target.value)}
              disabled={busy}
              className={`w-full tabular-nums ${inputClass}`}
            />
          </label>
        </div>
        <label>
          <span className={label}>Description (optional)</span>
          <textarea
            value={description}
            rows={2}
            maxLength={300}
            onChange={(e) => setDescription(e.target.value)}
            disabled={busy}
            className={`w-full py-2 ${inputClass}`}
          />
        </label>
        <RowError message={error} />
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className={`flex-1 ${saveButton}`}>
            {item ? "Save" : "Add item"}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className={plainButton}>
            {item ? "Close" : "Cancel"}
          </button>
          {item && (
            <button type="button" onClick={archive} disabled={busy} className={removeButton}>
              Archive
            </button>
          )}
        </div>
      </form>

      {item && <ModifierList item={item} reload={reload} />}
    </div>
  );
}

function ModifierList({ item, reload }) {
  const active = item.modifiers.filter((m) => !m.archived);
  const archived = item.modifiers.filter((m) => m.archived);
  return (
    <section className="mt-5 border-t border-dashed border-line pt-4">
      <h4 className="mb-2 text-sm font-bold uppercase tracking-widest text-ink-soft">Options</h4>
      <ul className="grid gap-2">
        {active.map((modifier) => (
          <ModifierRow key={`${modifier.id}:${modifier.name}:${modifier.price_cents}`} modifier={modifier} reload={reload} />
        ))}
      </ul>
      <AddModifierForm item={item} reload={reload} />
      {archived.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {archived.map((modifier) => (
            <ArchivedRow
              key={modifier.id}
              label={`${modifier.name} · +${formatPrice(modifier.price_cents)}`}
              restore={() => updateModifier(modifier.id, { archived: false })}
              reload={reload}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function ModifierRow({ modifier, reload }) {
  const [name, setName] = useState(modifier.name);
  const [price, setPrice] = useState(priceText(modifier.price_cents));
  const { busy, error, setError, run } = useAction();
  const changed = name.trim() !== modifier.name || parsePrice(price) !== modifier.price_cents;

  function save() {
    const priceCents = parsePrice(price);
    if (!name.trim()) return setError("Option name is required");
    if (priceCents === null) return setError(PRICE_HINT);
    run(async () => {
      await updateModifier(modifier.id, { name: name.trim(), price_cents: priceCents });
      await reload();
    });
  }

  function archive() {
    run(async () => {
      await updateModifier(modifier.id, { archived: true });
      await reload();
    });
  }

  return (
    <li>
      <div className="flex gap-2">
        <input
          aria-label="Option name"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          className={`flex-1 ${inputClass}`}
        />
        <input
          aria-label="Option price"
          value={price}
          inputMode="decimal"
          onChange={(e) => setPrice(e.target.value)}
          disabled={busy}
          className={`w-20 tabular-nums ${inputClass}`}
        />
        {changed ? (
          <button onClick={save} disabled={busy} className={saveButton}>
            Save
          </button>
        ) : (
          <button onClick={archive} disabled={busy} className={removeButton}>
            Archive
          </button>
        )}
      </div>
      <RowError message={error} />
    </li>
  );
}

function AddModifierForm({ item, reload }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("0.00");
  const { busy, error, setError, run } = useAction();

  async function submit(e) {
    e.preventDefault();
    const priceCents = parsePrice(price);
    if (!name.trim()) return setError("Option name is required");
    if (priceCents === null) return setError(PRICE_HINT);
    const ok = await run(async () => {
      await addModifier(item.id, name.trim(), priceCents);
      await reload();
    });
    if (ok) {
      setName("");
      setPrice("0.00");
    }
  }

  return (
    <form onSubmit={submit} className="mt-2">
      <div className="flex gap-2">
        <input
          aria-label="New option name"
          placeholder="New option, e.g. Extra cheese"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          className={`flex-1 ${inputClass}`}
        />
        <input
          aria-label="New option price"
          value={price}
          inputMode="decimal"
          onChange={(e) => setPrice(e.target.value)}
          disabled={busy}
          className={`w-20 tabular-nums ${inputClass}`}
        />
        <button type="submit" disabled={busy} className={saveButton}>
          Add
        </button>
      </div>
      <RowError message={error} />
    </form>
  );
}

function AddCategoryForm({ reload }) {
  const [name, setName] = useState("");
  const { busy, error, setError, run } = useAction();

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return setError("Category name is required");
    const ok = await run(async () => {
      await addCategory(name.trim());
      await reload();
    });
    if (ok) setName("");
  }

  return (
    <form onSubmit={submit} className="mt-6">
      <div className="flex gap-2">
        <input
          aria-label="New category name"
          placeholder="New category, e.g. Desserts"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          className={`flex-1 ${inputClass}`}
        />
        <button type="submit" disabled={busy} className={saveButton}>
          Add category
        </button>
      </div>
      <RowError message={error} />
    </form>
  );
}

function ArchivedRow({ label, restore, reload }) {
  const { busy, error, run } = useAction();
  return (
    <li className="rounded-xl border border-dashed border-line px-3 py-1">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-ink-soft line-through">{label}</span>
        <button
          onClick={() =>
            run(async () => {
              await restore();
              await reload();
            })
          }
          disabled={busy}
          className={`${smallRestore}`}
        >
          Restore
        </button>
      </div>
      <RowError message={error} />
    </li>
  );
}

const smallRestore = "min-h-11 shrink-0 rounded-xl px-3 font-bold text-accent-strong active:bg-accent-soft disabled:opacity-40";
