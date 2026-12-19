"""Fill an empty database with tables and a sample menu. Run from backend/: python -m app.seed"""

from sqlmodel import Session, select

from app.db import engine, init_db
from app.models import Category, DiningTable, MenuItem, ModifierOption

TABLE_SEATS = [2, 2, 4, 4, 4, 4, 6, 6, 2, 4, 8, 4]  # T1..T12
SERVER_NAMES = ["Ana", "Ben", "Cara", "Dev"]  # added by init_db when the servers table is created

# category -> [(name, price_cents, [(modifier name, price_cents), ...])]
MENU = {
    "Starters": [
        ("Garlic Bread", 650, [("Add cheese", 150), ("Extra garlic", 0)]),
        ("Chicken Wings", 1150, [("Extra sauce", 100), ("Make it spicy", 0), ("Ranch on the side", 0)]),
        ("Caesar Salad", 950, [("Add chicken", 400), ("No croutons", 0), ("Dressing on the side", 0)]),
        ("Tomato Soup", 750, [("Add grilled cheese", 350), ("No cream", 0)]),
        ("Fried Calamari", 1250, [("Extra aioli", 100), ("No lemon", 0)]),
    ],
    "Mains": [
        ("Classic Burger", 1650, [("No onions", 0), ("Add bacon", 250), ("Add cheese", 150), ("Gluten-free bun", 200)]),
        ("Veggie Burger", 1550, [("No onions", 0), ("Add avocado", 200), ("Vegan cheese", 150)]),
        ("Steak Frites", 2850, [("Medium rare", 0), ("Medium", 0), ("Well done", 0), ("Add peppercorn sauce", 300)]),
        ("Grilled Salmon", 2450, [("Sauce on the side", 0), ("Swap rice for salad", 0)]),
        ("Margherita Pizza", 1450, [("Add pepperoni", 250), ("Extra cheese", 200), ("Gluten-free crust", 300)]),
        ("Chicken Pasta", 1750, [("No mushrooms", 0), ("Extra parmesan", 100), ("Make it spicy", 0)]),
    ],
    "Sides": [
        ("Fries", 500, [("No salt", 0), ("Add truffle oil", 200)]),
        ("Sweet Potato Fries", 600, [("Chipotle mayo", 100), ("No salt", 0)]),
        ("Side Salad", 550, [("Dressing on the side", 0), ("No tomatoes", 0)]),
        ("Mac and Cheese", 700, [("Add bacon", 250), ("Extra sauce", 100)]),
        ("Seasonal Vegetables", 600, [("No butter", 0)]),
    ],
    "Drinks": [
        ("Cola", 350, [("No ice", 0), ("Diet", 0)]),
        ("Lemonade", 400, [("No ice", 0), ("Add mint", 50)]),
        ("Iced Tea", 350, [("Unsweetened", 0), ("No ice", 0)]),
        ("Coffee", 300, [("Oat milk", 75), ("Decaf", 0)]),
        ("Sparkling Water", 300, [("Add lemon", 0)]),
    ],
}


def seed(session: Session) -> bool:
    """Insert the sample data. Returns False (and changes nothing) if already seeded."""
    if session.exec(select(DiningTable)).first() is not None:
        return False

    for number, seats in enumerate(TABLE_SEATS, start=1):
        session.add(DiningTable(label=f"T{number}", seats=seats))

    for position, (category_name, items) in enumerate(MENU.items()):
        category = Category(name=category_name, position=position)
        for name, price_cents, modifiers in items:
            item = MenuItem(name=name, price_cents=price_cents)
            item.modifiers = [ModifierOption(name=m, price_cents=p) for m, p in modifiers]
            category.items.append(item)
        session.add(category)

    session.commit()
    return True


def main() -> None:
    init_db()
    with Session(engine) as session:
        if seed(session):
            item_count = sum(len(items) for items in MENU.values())
            print(f"Seeded {len(TABLE_SEATS)} tables and {item_count} menu items.")
        else:
            print("Database already has data; nothing to do.")


if __name__ == "__main__":
    main()
