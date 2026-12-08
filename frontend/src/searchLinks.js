// Footer "Trending Searches" / "Popular Searches" directory.
// Edit the lists below to change what customers see; each term runs a normal shop search when tapped.
// `label` is the translation key for the row heading (see i18n.searchlinks.js).
export const SEARCH_LINK_SECTIONS = [
  {
    id: "trending",
    title: "slTrendingTitle",
    rows: [
      { label: "slCategories", terms: ["Ice Creams", "Sunscreen", "Ice Cream Cake", "Cold Beverages", "Oats", "Card and Board Games", "Baby Shampoo", "Yoga Mats", "Crackers Shop", "Rice", "Tripod Stand", "Badam", "Ghee", "Cooking Oil", "Condom", "Salmon Fish"] },
      { label: "slProducts", terms: ["OnePlus 13R", "Wellcore Creatine Tango", "Nothing Phone 3a Lite", "Litchi", "iPhone cover", "Coconut Water", "Diet Coke", "Hocco Aamchi Ice Cream", "iPhone 18 Pro", "iPhone 15", "Vivo T4x", "iPhone 17 Pro Max", "Motorola Edge 60 Fusion", "Sky Lantern", "Motorola Edge 70 Fusion", "Alps Goodness Rosemary Water", "Ibugesic Plus", "Lighter"] },
      { label: "slBrands", terms: ["Ob & Gob", "Frido Pillow", "Dermi Cool", "Decathlon", "Miniso", "Kinder Joy", "Ramraj Cotton", "Pampers Diapers", "Blue Tokai", "Staze", "Choki Choki", "Hocco Ice Cream", "Just Herbs", "Impact Mints"] }
    ]
  },
  {
    id: "popular",
    title: "slPopularTitle",
    rows: [
      { label: "slTrending", terms: ["iPhone 17", "iPhone 18 Pro Max", "Diwali Lights", "iPhone Duo", "Pregnancy Test Kit", "Nua Pads", "Rosemary Water", "Crackers", "Soan Papdi", "Diwali Light", "Sandwich Maker", "Strawberry", "Leave In Conditioner", "Air Purifier", "OnePlus 13s", "Diwali Gift Hampers", "Sitafal", "Vivo T4x 5g", "Realme P4r 5g", "Kabuli Chana"] },
      { label: "slEvents", terms: ["New Year", "Makar Sankranti", "Pongal", "Republic Day", "Valentine's Day", "Eid ul-Fitr", "Holi", "Akshaya Tritiya", "Mother's Day", "Father's Day", "Independence Day", "Raksha Bandhan", "Ganesh Chaturthi", "Onam", "Navratri", "Durga Puja", "Karwa Chauth", "Diwali", "Bhai Dooj", "Christmas"] },
      { label: "slBrands", terms: ["Yakult", "My Muse", "Aashirvaad Atta", "Too Yumm", "Lays", "Figaro Olive Oil", "Nandini Milk", "Amul", "Mother Dairy Near Me", "Fortune Oil", "Superyou", "Durex Condoms", "Ferns and Petals"] },
      { label: "slCategories", terms: ["Grocery", "Cigarettes", "Chips", "Curd", "Hukka flavour", "Paan shop near me", "Eggs price", "Cheese slice", "Fresh fruits", "Fresh vegetables", "Refined oil", "Butter price", "Paneer price"] },
      { label: "slShop", terms: ["Electronics", "Fresh", "Fashion", "Beauty", "Pharmacy", "Pooja"] }
    ]
  }
];

// Footer "Categories" grid (5 columns on desktop). Tapping one searches for it.
export const FOOTER_CATEGORIES = [
  "Fruits & Vegetables", "Grocery", "Masala & Dry Fruits", "Sweet Cravings", "Frozen Food & Ice Creams",
  "Baby Food", "Dairy, Bread & Eggs", "Cold Drinks & Juices", "Snacks", "Meats, Fish & Eggs",
  "Breakfast & Sauces", "Tea, Coffee & More", "Biscuits", "Makeup & Beauty", "Bath & Body",
  "Cleaning Essentials", "Home Needs", "Electricals & Accessories", "Hygiene & Grooming", "Health & Baby Care",
  "Homegrown Brands", "Paan Corner"
];

// Footer "Cities" list.
export const FOOTER_CITIES = [
  "Agra", "Ahmedabad", "Ambala", "Amritsar", "Bareilly", "Belgavi", "Bengaluru", "Bhiwadi", "Chandigarh", "Chatrapati Sambhaji Nagar", "Chennai", "Coimbatore", "Davanagere", "Dehradun", "Delhi", "Faridabad",
  "Ghaziabad", "Gorakhpur", "Guntur", "Gurugram", "Hapur", "Haridwar", "Hisar", "Hosur", "Hubballi", "Hyderabad", "Indore", "Jaipur", "Jalandhar", "Kanpur", "Karimnagar", "Karnal", "Kochi", "Kolkata", "Kota", "Kurukshetra",
  "Lucknow", "Ludhiana", "Madurai", "Meerut", "Mehsana", "Mumbai", "Mysuru", "Nagpur", "Nashik", "Noida", "Palakkad", "Panchkula", "Panipat", "Patiala", "Prayagraj", "Puducherry", "Pune", "Rajkot", "Rewari",
  "Saharanpur", "SAS Nagar", "Sonipat", "Surat", "Tumkuru", "Udaipur", "Vadodara", "Valsad", "Varanasi", "Vellore", "Vijayawada", "Warangal"
];
