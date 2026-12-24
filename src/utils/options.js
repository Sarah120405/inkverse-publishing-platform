const stripeOptions = (clientSecret) => ({
  clientSecret,
  appearance: {
    theme: "night",
    variables: {
      colorPrimary: "#c9a84c",
      colorBackground: "#1a1714",
      colorText: "#f5eee6",
      colorDanger: "#df1b41",
      fontFamily: "Playfair Display, system-ui, sans-serif",
      borderRadius: "8px",
    },
    rules: {
      ".Input": {
        border: "1px solid rgba(245,238,230,0.15)",
        boxShadow: "none",
      },
      ".Input:focus": {
        border: "1px solid #c9a84c",
        boxShadow: "none",
      },
      ".AccordionItem": {
        border: "1px solid rgba(245,238,230,0.15)",
        boxShadow: "none",
      },
    },
  },
});

const subCategories = {
  Fiction: [
    "Literary Fiction",
    "Contemporary Fiction",
    "Adventure Fiction",
    "Urban Fiction",
    "Psychological Fiction",
  ],
  Fantasy: [
    "High Fantasy",
    "Dark Fantasy",
    "Urban Fantasy",
    "Epic Fantasy",
    "Paranormal Fantasy",
    "Fairy Tale",
  ],
  Mystery: [
    "Detective Fiction",
    "Cozy Mystery",
    "Crime Mystery",
    "Legal Mystery",
    "Amateur Sleuth",
  ],
  "Sci-Fi": [
    "Space Opera",
    "Cyberpunk",
    "Dystopian",
    "Time Travel",
    "Military Science Fiction",
    "Post-Apocalyptic",
  ],
  Thriller: [
    "Psychological Thriller",
    "Legal Thriller",
    "Medical Thriller",
    "Political Thriller",
    "Crime Thriller",
    "Suspense",
  ],
  Romance: [
    "Contemporary Romance",
    "Historical Romance",
    "Paranormal Romance",
    "Romantic Suspense",
    "Fantasy Romance",
    "Young Adult Romance",
  ],
  "Historical-Fiction": [
    "Ancient Historical Fiction",
    "Medieval Fiction",
    "World War Fiction",
    "Renaissance Fiction",
    "Regency Fiction",
  ],
  Horror: [
    "Supernatural Horror",
    "Psychological Horror",
    "Gothic Horror",
    "Cosmic Horror",
    "Folk Horror",
    "Body Horror",
  ],
};

const bookInfoFields = [
  {
    name: "pages",
    label: "Page Count (Approx.)",
    type: "number",
    placeholder: "e.g. 320",
  },
  {
    name: "publishDate",
    label: "Publication Date",
    type: "date",
  },
];

export { stripeOptions, subCategories, bookInfoFields };
