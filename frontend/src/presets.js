export const DEFAULT_PASSENGER = {
  pclass: 1,
  sex: "female",
  age: 28,
  sibsp: 0,
  parch: 0,
  fare: 100.0,
  embarked: "C",
};

export const PRESET_SCENARIOS = [
  {
    id: "first-class-woman",
    label: "1st-Class Woman (Cherbourg)",
    data: {
      pclass: 1,
      sex: "female",
      age: 28,
      sibsp: 0,
      parch: 0,
      fare: 100.0,
      embarked: "C",
    },
  },
  {
    id: "third-class-man",
    label: "3rd-Class Solo Man",
    data: {
      pclass: 3,
      sex: "male",
      age: 30,
      sibsp: 0,
      parch: 0,
      fare: 7.75,
      embarked: "S",
    },
  },
  {
    id: "second-class-child",
    label: "2nd-Class Child w/ Family",
    data: {
      pclass: 2,
      sex: "male",
      age: 6,
      sibsp: 1,
      parch: 2,
      fare: 33.0,
      embarked: "S",
    },
  },
  {
    id: "large-family-steerage",
    label: "Large 3rd-Class Family",
    data: {
      pclass: 3,
      sex: "female",
      age: 34,
      sibsp: 1,
      parch: 4,
      fare: 31.28,
      embarked: "Q",
    },
  },
];
