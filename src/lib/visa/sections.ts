import { SCANS, type FileType } from "./files";
import { text, type Answers, type Field, type Option, type Row, type Section } from "./types";

// Every question in the visa application. The form, the review page and the
// server's validation are all driven by this file: add a field here and it
// appears, saves and validates everywhere.

/** What can be uploaded as supporting papers. */
export const PAPERS: FileType[] = [...SCANS, "xlsx", "csv", "docx"];

const is =
  (id: string, ...values: string[]) =>
  (answers: Answers) =>
    values.includes(text(answers, id));
const yes = (id: string) => is(id, "yes");
const anyYes =
  (...ids: string[]) =>
  (answers: Answers) =>
    ids.some((id) => yes(id)(answers));

const isMinor = (answers: Answers) => {
  const born = text(answers, "dateOfBirth");
  if (!born) return false;
  const limit = new Date();
  limit.setUTCFullYear(limit.getUTCFullYear() - 18);
  return born > limit.toISOString().slice(0, 10);
};

/** A yes/no question that asks for details when the answer is yes. */
const ask = (id: string, label: string, details = "Give details"): Field[] => [
  { id, label, type: "yesno", required: true },
  {
    id: `${id}Details`,
    label: details,
    type: "textarea",
    required: true,
    when: yes(id),
  },
];

/** An optional upload of supporting papers. */
const upload = (
  id: string,
  label: string,
  options: Pick<Field, "when" | "hint" | "fileTypes"> = {},
): Field => ({ id, label, type: "files", fileTypes: PAPERS, ...options });

const address = (
  prefix: string,
  options: { required?: boolean; when?: Field["when"] } = {},
): Field[] => {
  const { required, when } = options;
  return [
    { id: `${prefix}Line1`, label: "Address line 1", type: "text", required, when },
    { id: `${prefix}Line2`, label: "Address line 2", type: "text", when },
    { id: `${prefix}City`, label: "City or town", type: "text", required, when },
    { id: `${prefix}State`, label: "State or province", type: "text", when },
    { id: `${prefix}Postcode`, label: "PIN or postal code", type: "text", max: 20, when },
    { id: `${prefix}Country`, label: "Country", type: "country", required, when },
  ];
};

const parent = (prefix: string, who: string): Field[] => [
  { id: `${prefix}Unknown`, label: `${who}'s details are not known`, type: "check" },
  ...(
    [
      { id: `${prefix}GivenNames`, label: "First name", type: "text", format: "name", required: true },
      { id: `${prefix}Surname`, label: "Last name", type: "text", format: "name" },
      { id: `${prefix}DateOfBirth`, label: "Date of birth", type: "date", date: "past" },
      { id: `${prefix}BirthPlace`, label: "City of birth", type: "text" },
      { id: `${prefix}BirthCountry`, label: "Country of birth", type: "country" },
      { id: `${prefix}Nationality`, label: "Nationality", type: "country", required: true },
      { id: `${prefix}PreviousNationality`, label: "Previous nationality", type: "country" },
      { id: `${prefix}Occupation`, label: "Occupation", type: "text" },
    ] satisfies Field[]
  ).map((field: Field) => ({
    ...field,
    when: (answers: Answers, row: Record<string, string>) =>
      text(answers, `${prefix}Unknown`) !== "yes" &&
      (field.when?.(answers, row) ?? true),
  })),
];

/** Whether a parent is in the country being visited. */
const inDestination = (prefix: string, who: string): Field[] => {
  const known = (answers: Answers) => text(answers, `${prefix}Unknown`) !== "yes";
  return [
    {
      id: `${prefix}InDestination`,
      label: `Is your ${who} in this country now?`,
      type: "yesno",
      when: known,
    },
    {
      id: `${prefix}DestinationStatus`,
      label: `Your ${who}'s immigration status there`,
      type: "text",
      hint: "For example citizen, permanent resident, visitor.",
      when: (answers) => known(answers) && yes(`${prefix}InDestination`)(answers),
    },
  ];
};

/** Asked for each brother, sister or other family member. */
const RELATIVE: Field[] = [
  { id: "name", label: "Full name", type: "text", required: true },
  { id: "dateOfBirth", label: "Date of birth", type: "date", date: "past" },
  { id: "nationality", label: "Nationality", type: "country" },
  { id: "livesIn", label: "Country they live in", type: "country" },
  { id: "occupation", label: "Occupation", type: "text" },
  { id: "phone", label: "Phone", type: "tel" },
];

const HAS_SPOUSE = ["married", "separated", "partnership"];
const HAD_SPOUSE = ["divorced", "widowed"];
const EMPLOYED = ["employed", "self-employed", "government"];

const MARITAL_STATUS: Option[] = [
  ["single", "Single"],
  ["married", "Married"],
  ["partnership", "Civil or registered partnership"],
  ["separated", "Separated"],
  ["divorced", "Divorced"],
  ["widowed", "Widowed"],
];

/** Advice for passports that run out within six months of the trip. */
const shortValidity: Field["warn"] = (v, a) => {
  const leave = text(a, "departureDate");
  if (!leave) return;
  const limit = new Date(leave);
  limit.setUTCMonth(limit.getUTCMonth() + 6);
  if (v < limit.toISOString().slice(0, 10))
    return "Less than 6 months left after your trip. Many countries will refuse this, so check before you apply.";
};

const rowIs =
  (id: string, ...values: string[]) =>
  (_answers: Answers, row: Row) =>
    values.includes(row[id] ?? "");

/** Asked for each person travelling along: the main questions the traveller gets. */
const COMPANION: Field[] = [
  {
    id: "relationship",
    label: "Relationship to you",
    type: "select",
    required: true,
    options: [
      ["spouse", "Spouse or partner"],
      ["child", "Son or daughter"],
      ["parent", "Parent"],
      ["sibling", "Brother or sister"],
      ["relative", "Other relative"],
      ["friend", "Friend"],
      ["colleague", "Colleague"],
      ["group", "Member of the same tour group"],
      ["other", "Other"],
    ],
  },
  { id: "relationshipOther", label: "Describe the relationship", type: "text", required: true, when: rowIs("relationship", "relative", "other") },

  { id: "givenNames", heading: "Personal details", label: "First name", type: "text", format: "name", required: true, hint: "As in their passport, with any middle names." },
  { id: "surname", label: "Last name", type: "text", format: "name", hint: "Leave blank if their passport has none." },
  { id: "otherNames", label: "Other names used", type: "text", hint: "For example a maiden name." },
  { id: "sex", label: "Sex", type: "select", required: true, options: [["female", "Female"], ["male", "Male"], ["x", "X or unspecified"]] },
  { id: "dateOfBirth", label: "Date of birth", type: "date", date: "past", required: true },
  { id: "maritalStatus", label: "Marital status", type: "select", required: true, options: MARITAL_STATUS },
  { id: "birthCity", label: "City or town of birth", type: "text", required: true },
  { id: "birthState", label: "State or province of birth", type: "text" },
  { id: "birthCountry", label: "Country of birth", type: "country", required: true },
  { id: "nationality", label: "Current nationality", type: "country", required: true },
  { id: "otherNationality", label: "Other nationality, if any", type: "country" },
  { id: "nationalId", label: "National identity number", type: "text", max: 40 },

  { id: "mobile", heading: "Contact", label: "Mobile number", type: "tel" },
  { id: "email", label: "Email", type: "email" },
  { id: "sameAddress", label: "Do they live at your address?", type: "yesno", required: true },
  { id: "address", label: "Their full address", type: "textarea", required: true, when: rowIs("sameAddress", "no") },

  { id: "passport", heading: "Passport", label: "Passport number", type: "text", format: "document", required: true },
  { id: "passportCountry", label: "Issuing country", type: "country", required: true },
  { id: "passportPlace", label: "Place of issue", type: "text" },
  {
    id: "passportIssued",
    label: "Date of issue",
    type: "date",
    date: "past",
    required: true,
    check: (v, _a, row) => (v < (row.dateOfBirth ?? "") ? "This is before their date of birth." : undefined),
  },
  {
    id: "passportExpires",
    label: "Date of expiry",
    type: "date",
    required: true,
    check: (v, a, row) => {
      if (v <= (row.passportIssued ?? "")) return "Expiry must be after the date of issue.";
      if (v <= text(a, "departureDate")) return "This passport expires before the trip ends. It must be renewed first.";
    },
    warn: shortValidity,
  },

  { id: "occupation", heading: "Work and travel history", label: "Occupation", type: "text", hint: "For a child or student, write that." },
  { id: "employer", label: "Employer, business or school", type: "text" },
  { id: "visitedBefore", label: "Have they visited this country before?", type: "yesno" },
  { id: "visaRefused", label: "Have they ever been refused a visa or entry to any country?", type: "yesno", required: true },
  { id: "visaRefusedDetails", label: "Country, date and reason", type: "textarea", required: true, when: rowIs("visaRefused", "yes") },

  { id: "passportFiles", heading: "Documents", label: "Passport copy", type: "files", hint: "The page with their photo, the last page, and any pages with visas or stamps." },
  { id: "photoFiles", label: "Passport-size photo", type: "files", fileTypes: ["png", "jpg"] },
  { id: "identityFiles", label: "National identity card", type: "files", fileTypes: PAPERS },
  { id: "birthCertificateFiles", label: "Birth certificate", type: "files", fileTypes: PAPERS },
  { id: "relationshipFiles", label: "Proof of your relationship", type: "files", fileTypes: PAPERS, hint: "For example a marriage certificate.", when: rowIs("relationship", "spouse", "child", "parent", "sibling", "relative") },
  { id: "workFiles", label: "Proof of work or study", type: "files", fileTypes: PAPERS },
  { id: "otherFiles", label: "Any other documents", type: "files", fileTypes: PAPERS },
];

/** About one trip: asked in every visa application. */
export const TRIP_SECTIONS: Section[] = [
  {
    id: "trip",
    title: "Travel plan",
    groups: [
      {
        title: "Visa",
        fields: [
          { id: "destination", label: "Country you are applying to visit", type: "country", required: true },
          {
            id: "visaType",
            label: "Type of visa",
            type: "select",
            required: true,
            options: [
              ["tourist", "Tourist"],
              ["family", "Visiting family or friends"],
              ["business", "Business"],
              ["conference", "Conference or event"],
              ["student", "Student"],
              ["work", "Work"],
              ["medical", "Medical treatment"],
              ["transit", "Transit"],
              ["journalist", "Journalist or media"],
              ["religious", "Religious or pilgrimage"],
              ["sports", "Sports or cultural performance"],
              ["dependent", "Joining a spouse or parent"],
              ["other", "Other"],
            ],
          },
          { id: "visaTypeOther", label: "Which type of visa?", type: "text", required: true, when: is("visaType", "other") },
          {
            id: "entries",
            label: "Number of entries",
            type: "select",
            required: true,
            options: [
              ["single", "Single"],
              ["double", "Double"],
              ["multiple", "Multiple"],
            ],
          },
          {
            id: "processing",
            label: "Processing speed",
            type: "select",
            options: [
              ["standard", "Standard"],
              ["priority", "Priority or express, where offered"],
            ],
          },
          { id: "applyingFrom", label: "Country you are applying from", type: "country", required: true },
          { id: "applyingCity", label: "Preferred city for the appointment", type: "text" },
          {
            id: "purposeDetails",
            label: "What will you do on this trip?",
            type: "textarea",
            required: true,
            hint: "A few sentences: places you will see, people or events you will attend.",
          },
        ],
      },
      {
        title: "Travel dates",
        fields: [
          { id: "arrivalDate", label: "Arrival date", type: "date", date: "future", required: true },
          {
            id: "departureDate",
            label: "Departure date",
            type: "date",
            date: "future",
            required: true,
            check: (value, answers) =>
              value < text(answers, "arrivalDate")
                ? "Departure must be on or after the arrival date."
                : undefined,
            // The passport is in the profile, so its advice is shown here too.
            warn: (_value, answers) => {
              const expires = text(answers, "passportExpires");
              return expires ? shortValidity(expires, answers, {}) : undefined;
            },
          },
          { id: "entryPoint", label: "Airport or border where you will enter", type: "text" },
          { id: "exitPoint", label: "Airport or border where you will leave", type: "text" },
          { id: "firstEntryCountry", label: "First country you will enter", type: "country", hint: "If you pass through another country first." },
          { id: "datesFlexible", label: "Can your dates change?", type: "yesno" },
          {
            id: "otherCountries",
            label: "Other countries on this trip",
            type: "list",
            itemName: "country",
            fields: [
              { id: "country", label: "Country", type: "country", required: true },
              { id: "from", label: "From", type: "date" },
              { id: "to", label: "To", type: "date", check: (v, _a, row) => (row.from && v < row.from ? "Must be on or after the start date." : undefined) },
            ],
          },
        ],
      },
      {
        title: "Business or event details",
        when: is("visaType", "business", "conference", "journalist", "sports", "religious"),
        fields: [
          { id: "eventOrganisation", label: "Company or organisation you will visit", type: "text", required: true },
          { id: "eventName", label: "Name of the event or meeting", type: "text" },
          { id: "eventContact", label: "Contact person", type: "text" },
          { id: "eventPhone", label: "Phone", type: "tel" },
          { id: "eventEmail", label: "Email", type: "email" },
          { id: "eventRegistration", label: "Company registration or event reference number", type: "text" },
          ...address("event"),
          upload("eventFiles", "Invitation letter or event registration"),
        ],
      },
      {
        title: "Study details",
        when: is("visaType", "student"),
        fields: [
          { id: "schoolName", label: "School or university", type: "text", required: true },
          { id: "courseName", label: "Course", type: "text", required: true },
          { id: "courseLevel", label: "Level of study", type: "text", hint: "For example Bachelor's, Master's, language course." },
          { id: "courseStart", label: "Course start date", type: "date", required: true },
          { id: "courseEnd", label: "Course end date", type: "date", required: true, check: (v, a) => (v < text(a, "courseStart") ? "Must be after the course starts." : undefined) },
          { id: "admissionNumber", label: "Admission reference", type: "text", hint: "For example CAS, SEVIS, I-20, COE or letter of acceptance number." },
          { id: "tuitionFee", label: "Tuition fee, with currency", type: "text" },
          { id: "languageTest", label: "Language test and score", type: "text", hint: "For example IELTS 7.0." },
          ...address("school"),
          upload("admissionFiles", "Admission letter and course documents"),
        ],
      },
      {
        title: "Job details",
        when: is("visaType", "work"),
        fields: [
          { id: "workEmployer", label: "Employer in the destination", type: "text", required: true },
          { id: "workTitle", label: "Job title", type: "text", required: true },
          { id: "workStart", label: "Start date", type: "date", required: true },
          { id: "workEnd", label: "Contract end date", type: "date" },
          { id: "workSalary", label: "Salary, with currency", type: "text" },
          { id: "workPermit", label: "Work permit or sponsorship number", type: "text" },
          { id: "workContact", label: "Contact person", type: "text" },
          { id: "workPhone", label: "Phone", type: "tel" },
          { id: "workEmail", label: "Email", type: "email" },
          ...address("work"),
          upload("workVisaFiles", "Job contract, offer letter or work permit"),
        ],
      },
      {
        title: "Medical treatment details",
        when: is("visaType", "medical"),
        fields: [
          { id: "hospitalName", label: "Hospital or clinic", type: "text", required: true },
          { id: "doctorName", label: "Doctor", type: "text" },
          { id: "treatment", label: "Treatment planned", type: "textarea", required: true },
          { id: "treatmentStart", label: "Treatment start date", type: "date" },
          { id: "treatmentCost", label: "Estimated cost, with currency", type: "text" },
          { id: "hospitalPhone", label: "Hospital phone", type: "tel" },
          { id: "attendantName", label: "Attendant travelling with you", type: "text" },
          ...address("hospital"),
          upload("treatmentFiles", "Hospital letter and medical reports"),
        ],
      },
      {
        title: "Transit details",
        when: is("visaType", "transit"),
        fields: [
          { id: "onwardCountry", label: "Final destination", type: "country", required: true },
          { id: "onwardDate", label: "Onward travel date", type: "date", required: true },
          { id: "onwardTransport", label: "Onward flight or transport number", type: "text" },
          { id: "onwardVisa", label: "Do you have a visa or permit for the final destination?", type: "yesno", required: true },
          { id: "leavingAirport", label: "Will you leave the airport during transit?", type: "yesno", required: true },
          upload("onwardFiles", "Onward ticket and visa"),
        ],
      },
    ],
  },
  {
    id: "visit",
    title: "Your destination",
    groups: [
      {
        title: "The country you are visiting",
        fields: [
          { id: "visitedBefore", label: "Have you been there before?", type: "yesno", required: true },
          {
            id: "previousVisits",
            label: "Previous visits",
            type: "list",
            itemName: "visit",
            required: true,
            when: yes("visitedBefore"),
            fields: [
              { id: "arrived", label: "Arrived", type: "date", date: "past", required: true },
              { id: "left", label: "Left", type: "date", date: "past", required: true, check: (v, _a, row) => (row.arrived && v < row.arrived ? "Must be on or after the arrival date." : undefined) },
              { id: "purpose", label: "Purpose", type: "text" },
            ],
          },
          { id: "hadVisaBefore", label: "Have you held a visa for it before?", type: "yesno", required: true },
          { id: "lastVisaNumber", label: "Last visa number", type: "text", max: 40, when: yes("hadVisaBefore") },
          { id: "lastVisaType", label: "Last visa type", type: "text", when: yes("hadVisaBefore") },
          { id: "lastVisaIssued", label: "Issued on", type: "date", date: "past", when: yes("hadVisaBefore") },
          { id: "lastVisaExpires", label: "Valid until", type: "date", when: yes("hadVisaBefore") },
          { id: "lastVisaPlace", label: "Issued at", type: "text", when: yes("hadVisaBefore") },
          { id: "fingerprinted", label: "Have you given fingerprints for a visa before?", type: "yesno" },
          { id: "fingerprintDate", label: "Date given, if known", type: "date", date: "past", when: yes("fingerprinted") },
          { id: "immigrantPetition", label: "Has anyone applied for you to live there permanently?", type: "yesno" },
          { id: "immigrantPetitionDetails", label: "Give details", type: "textarea", required: true, when: yes("immigrantPetition") },
          upload("lastVisaFiles", "Copies of earlier visas", { when: yes("hadVisaBefore") }),
        ],
      },
      {
        title: "Family in this country",
        fields: [
          { id: "hasRelatives", label: "Do you have relatives in the country you are visiting?", type: "yesno", required: true },
          {
            id: "relatives",
            label: "Relatives there",
            type: "list",
            itemName: "relative",
            required: true,
            when: yes("hasRelatives"),
            fields: [
              { id: "name", label: "Full name", type: "text", required: true },
              { id: "relation", label: "Relationship to you", type: "text", required: true },
              { id: "status", label: "Immigration status", type: "text", hint: "For example citizen or permanent resident." },
              { id: "phone", label: "Phone", type: "tel" },
              { id: "address", label: "Address", type: "text", max: 300 },
            ],
          },
          upload("relativesFiles", "Relatives' ID or proof of status", { when: yes("hasRelatives") }),
          ...inDestination("father", "father"),
          ...inDestination("mother", "mother"),
        ],
      },
    ],
  },
  {
    id: "stay",
    title: "Stay and companions",
    groups: [
      {
        title: "Where you will stay",
        fields: [
          {
            id: "stayType",
            label: "Accommodation",
            type: "select",
            required: true,
            options: [
              ["hotel", "Hotel or rental"],
              ["host", "With family or friends"],
              ["organisation", "Provided by a company or school"],
              ["cruise", "Cruise or ship"],
              ["undecided", "Not booked yet"],
              ["none", "Not staying overnight"],
            ],
          },
          {
            id: "stays",
            label: "Places you will stay",
            type: "list",
            itemName: "place",
            required: true,
            when: is("stayType", "hotel", "organisation", "cruise"),
            fields: [
              { id: "name", label: "Name", type: "text", required: true },
              { id: "address", label: "Address", type: "text", required: true, max: 300 },
              { id: "checkIn", label: "Check-in", type: "date", required: true },
              { id: "checkOut", label: "Check-out", type: "date", required: true, check: (v, _a, row) => (row.checkIn && v < row.checkIn ? "Must be on or after check-in." : undefined) },
              { id: "phone", label: "Phone", type: "tel" },
              { id: "booking", label: "Booking reference", type: "text", max: 60 },
            ],
          },
          upload("stayFiles", "Accommodation bookings", { when: is("stayType", "hotel", "organisation", "cruise") }),
        ],
      },
      {
        title: "Host or inviting person",
        when: (a) => is("stayType", "host")(a) || is("visaType", "family", "dependent")(a),
        fields: [
          { id: "hostName", label: "Full name", type: "text", required: true },
          { id: "hostRelation", label: "Relationship to you", type: "text", required: true },
          { id: "hostDateOfBirth", label: "Date of birth", type: "date", date: "past" },
          { id: "hostNationality", label: "Nationality", type: "country" },
          { id: "hostStatus", label: "Immigration status", type: "text", hint: "For example citizen or permanent resident." },
          { id: "hostDocument", label: "ID, passport or residence permit number", type: "text", max: 40 },
          { id: "hostOccupation", label: "Occupation", type: "text" },
          { id: "hostPhone", label: "Phone", type: "tel", required: true },
          { id: "hostEmail", label: "Email", type: "email" },
          ...address("host", { required: true }),
          { id: "invitationNumber", label: "Invitation letter or sponsorship reference", type: "text", max: 60 },
          upload("hostFiles", "Invitation letter and host's ID"),
        ],
      },
      {
        title: "Transport",
        fields: [
          { id: "ticketsBooked", label: "Have you booked your tickets?", type: "yesno", required: true },
          { id: "arrivalTransport", label: "Arrival flight or transport number", type: "text", when: yes("ticketsBooked") },
          { id: "arrivalFrom", label: "Arriving from", type: "text", when: yes("ticketsBooked") },
          { id: "departureTransport", label: "Departure flight or transport number", type: "text", when: yes("ticketsBooked") },
          { id: "ticketReference", label: "Booking reference (PNR)", type: "text", max: 40, when: yes("ticketsBooked") },
          upload("ticketFiles", "Tickets or travel itinerary"),
        ],
      },
      {
        title: "Travel companions",
        fields: [
          { id: "hasCompanions", label: "Is anyone travelling with you?", type: "yesno", required: true },
          {
            id: "companions",
            label: "Companions",
            type: "list",
            itemName: "companion",
            required: true,
            when: yes("hasCompanions"),
            place: { city: "birthCity", state: "birthState", country: "birthCountry" },
            fields: COMPANION,
          },
          { id: "groupName", label: "Tour group name, if any", type: "text" },
        ],
      },
    ],
  },
  {
    id: "money",
    title: "Money and insurance",
    groups: [
      {
        title: "Paying for the trip",
        fields: [
          {
            id: "payer",
            label: "Who is paying?",
            type: "select",
            required: true,
            options: [
              ["self", "I am"],
              ["family", "A family member"],
              ["employer", "My employer"],
              ["host", "My host or the inviting organisation"],
              ["scholarship", "Scholarship or government"],
              ["other", "Someone else"],
            ],
          },
          { id: "tripBudget", label: "Total trip budget, with currency", type: "text", required: true },
          {
            id: "fundsProof",
            label: "Money available for the trip",
            type: "multi",
            required: true,
            options: [
              ["cash", "Cash"],
              ["cards", "Credit or debit cards"],
              ["bank", "Bank savings"],
              ["travellers", "Travel card or cheques"],
              ["prepaid-stay", "Prepaid accommodation"],
              ["prepaid-transport", "Prepaid transport"],
              ["sponsor", "Covered by sponsor"],
            ],
          },
        ],
      },
      {
        title: "Sponsor",
        when: is("payer", "family", "employer", "host", "scholarship", "other"),
        fields: [
          { id: "sponsorName", label: "Name of person or organisation", type: "text", required: true },
          { id: "sponsorRelation", label: "Relationship to you", type: "text", required: true },
          { id: "sponsorPhone", label: "Phone", type: "tel", required: true },
          { id: "sponsorEmail", label: "Email", type: "email" },
          { id: "sponsorOccupation", label: "Occupation or type of business", type: "text" },
          { id: "sponsorIncome", label: "Yearly income, with currency", type: "text" },
          { id: "sponsorAmount", label: "Amount they will pay, with currency", type: "text" },
          { id: "sponsorAddress", label: "Address", type: "textarea", required: true },
          upload("sponsorFiles", "Sponsor letter and sponsor's bank statements"),
        ],
      },
      {
        title: "Travel insurance",
        fields: [
          { id: "hasInsurance", label: "Do you have travel insurance?", type: "yesno", required: true },
          { id: "insurer", label: "Insurance company", type: "text", required: true, when: yes("hasInsurance") },
          { id: "policyNumber", label: "Policy number", type: "text", max: 60, required: true, when: yes("hasInsurance") },
          { id: "insuranceCover", label: "Amount covered, with currency", type: "text", when: yes("hasInsurance") },
          { id: "insuranceFrom", label: "Valid from", type: "date", when: yes("hasInsurance") },
          { id: "insuranceTo", label: "Valid until", type: "date", when: yes("hasInsurance"), check: (v, a) => (v < text(a, "insuranceFrom") ? "Must be after the start date." : undefined) },
          { id: "insurancePhone", label: "Emergency phone", type: "tel", when: yes("hasInsurance") },
          upload("insuranceFiles", "Insurance policy", { when: yes("hasInsurance") }),
        ],
      },
    ],
  },
  {
    id: "readiness",
    title: "Before you travel",
    groups: [
      {
        title: "Health on this trip",
        fields: [
          ...ask("contagiousDisease", "Do you have a serious contagious disease, such as tuberculosis?"),
          ...ask("medicalCondition", "Do you have a condition that may need treatment during the trip?", "Condition and medicines you take"),
          { id: "pregnant", label: "Are you pregnant?", type: "yesno", when: is("sex", "female", "x"), hint: "Leave blank if it does not apply." },
          { id: "dueDate", label: "Due date", type: "date", when: (a) => is("sex", "female", "x")(a) && yes("pregnant")(a) },
          upload("healthFiles", "Medical reports or prescriptions", { when: anyYes("contagiousDisease", "medicalCondition") }),
        ],
      },
      {
        title: "Travelling under 18",
        when: isMinor,
        fields: [
          { id: "guardianConsent", label: "Do all parents or guardians agree to this trip?", type: "yesno", required: true },
          upload("guardianFiles", "Signed consent letter and guardian's ID"),
        ],
      },
      {
        title: "Other details",
        fields: [
          { id: "leaveApproved", label: "Has your leave been approved?", type: "yesno", when: is("workStatus", "employed", "government") },
          { id: "canReturn", label: "Are you allowed to return to the country you live in after this trip?", type: "yesno", required: true, when: yes("livesAbroad") },
          { id: "passportBlankPages", label: "Number of blank pages", type: "number" },
          { id: "additionalInfo", label: "Anything else the visa office should know", type: "textarea" },
          upload("additionalFiles", "Any other documents"),
        ],
      },
    ],
  },
  {
    id: "declaration",
    title: "Declaration",
    groups: [
      {
        title: "Who filled in this form",
        fields: [
          { id: "preparedByOther", label: "Did someone else fill in this form for you?", type: "yesno", required: true },
          { id: "preparerName", label: "Their full name", type: "text", required: true, when: yes("preparedByOther") },
          { id: "preparerRelation", label: "Relationship or company", type: "text", required: true, when: yes("preparedByOther") },
          { id: "preparerContact", label: "Phone or email", type: "text", required: true, when: yes("preparedByOther") },
          upload("preparerFiles", "Your authorisation letter for this person", { when: yes("preparedByOther") }),
        ],
      },
      {
        title: "Your confirmation",
        travellerOnly: true,
        fields: [
          { id: "confirmTrue", label: "The information I have given is complete and correct.", type: "check", required: true },
          { id: "confirmConsent", label: "Time Tours may use this information to prepare my visa application and share it with the visa office.", type: "check", required: true },
          { id: "confirmDecision", label: "I understand that the visa office makes the final decision and a visa is not guaranteed.", type: "check", required: true },
          { id: "signature", label: "Type your full name as your signature", type: "text", required: true },
          { id: "signaturePlace", label: "Place", type: "text", required: true },
        ],
      },
    ],
  },
];

/**
 * About the person, and the same for every trip: asked once, in the personal
 * profile, and copied into each application.
 */
export const PROFILE_SECTIONS: Section[] = [
  {
    id: "personal",
    title: "Personal details",
    groups: [
      {
        title: "Your photo",
        fields: [
          upload("photoFiles", "Passport-size photo", {
            fileTypes: ["png", "jpg"],
            hint: "A recent colour photo of your face against a plain light background.",
          }),
        ],
      },
      {
        title: "Name",
        hint: "Exactly as printed in your passport.",
        fields: [
          { id: "givenNames", label: "First name", type: "text", format: "name", required: true, hint: "Shown as Given names in your passport. Include any middle names." },
          { id: "surname", label: "Last name", type: "text", format: "name", hint: "Shown as Surname in your passport. Leave blank if it has none." },
          { id: "nativeName", label: "Full name in your own script", type: "text", hint: "For example in Hindi, Arabic or Chinese." },
          { id: "title", label: "Title", type: "select", options: [["mr", "Mr"], ["mrs", "Mrs"], ["ms", "Ms"], ["miss", "Miss"], ["mx", "Mx"], ["dr", "Dr"], ["prof", "Prof"], ["rev", "Rev"]] },
          { id: "hasOtherNames", label: "Have you ever used another name?", type: "yesno", required: true, hint: "Maiden name, previous name, alias or religious name." },
          {
            id: "otherNames",
            label: "Other names",
            type: "list",
            itemName: "name",
            required: true,
            when: yes("hasOtherNames"),
            fields: [
              { id: "name", label: "Full name", type: "text", required: true },
              { id: "kind", label: "Kind of name", type: "select", options: [["maiden", "Maiden name"], ["previous", "Previous legal name"], ["alias", "Alias"], ["other", "Other"]] },
              { id: "until", label: "Used until", type: "date", date: "past" },
            ],
          },
          upload("nameChangeFiles", "Proof of name change", { when: yes("hasOtherNames") }),
        ],
      },
      {
        title: "Birth and status",
        fields: [
          { id: "sex", label: "Sex", type: "select", required: true, hint: "As shown in your passport.", options: [["female", "Female"], ["male", "Male"], ["x", "X or unspecified"]] },
          { id: "dateOfBirth", label: "Date of birth", type: "date", date: "past", required: true },
          {
            id: "maritalStatus",
            label: "Marital status",
            type: "select",
            required: true,
            options: MARITAL_STATUS,
          },
        ],
      },
      {
        title: "Place of birth",
        hint: "Enter the city first and we'll fill in the state and country. You can change them.",
        place: { city: "birthCity", state: "birthState", country: "birthCountry" },
        fields: [
          { id: "birthCity", label: "City or town of birth", type: "text", required: true },
          { id: "birthState", label: "State or province of birth", type: "text" },
          { id: "birthCountry", label: "Country of birth", type: "country", required: true },
        ],
      },
      {
        title: "Nationality and identity numbers",
        fields: [
          { id: "nationality", label: "Current nationality", type: "country", required: true },
          { id: "birthNationality", label: "Nationality at birth", type: "country", required: true },
          { id: "nationalityHow", label: "How did you get your current nationality?", type: "select", options: [["birth", "By birth or descent"], ["naturalisation", "By naturalisation"], ["marriage", "By marriage"], ["other", "Other"]] },
          { id: "hasOtherNationality", label: "Do you hold, or have you held, any other nationality?", type: "yesno", required: true },
          {
            id: "otherNationalities",
            label: "Other nationalities",
            type: "list",
            itemName: "nationality",
            required: true,
            when: yes("hasOtherNationality"),
            fields: [
              { id: "country", label: "Country", type: "country", required: true },
              { id: "passport", label: "Passport number", type: "text", format: "document" },
              { id: "from", label: "Held from", type: "date", date: "past" },
              { id: "to", label: "Held until", type: "date", hint: "Leave blank if you still hold it." },
            ],
          },
          { id: "nationalId", label: "National identity number", type: "text", max: 40, hint: "For example Aadhaar, Emirates ID or CNIC." },
          { id: "taxId", label: "Tax number", type: "text", max: 40, hint: "For example PAN." },
          { id: "religion", label: "Religion", type: "text" },
          upload("otherNationalityFiles", "Other passports or citizenship papers", { when: yes("hasOtherNationality") }),
          upload("identityFiles", "National identity card"),
          upload("birthCertificateFiles", "Birth certificate"),
        ],
      },
    ],
  },
  {
    id: "passport",
    title: "Passport",
    groups: [
      {
        title: "Copy of your passport",
        hint: "Upload clear photos or scans of the page with your photo, the last page, and any pages with visas or stamps.",
        fields: [{ id: "passportFiles", label: "Passport", type: "files" }],
      },
      {
        title: "Current passport",
        fields: [
          {
            id: "passportType",
            label: "Passport type",
            type: "select",
            required: true,
            options: [
              ["ordinary", "Ordinary"],
              ["diplomatic", "Diplomatic"],
              ["official", "Official or service"],
              ["emergency", "Emergency or temporary"],
              ["refugee", "Refugee or stateless travel document"],
              ["other", "Other travel document"],
            ],
          },
          { id: "passportNumber", label: "Passport number", type: "text", format: "document", required: true },
          { id: "passportCountry", label: "Issuing country", type: "country", required: true },
          { id: "passportPlace", label: "Place of issue", type: "text", required: true },
          { id: "passportAuthority", label: "Issuing authority", type: "text" },
          { id: "passportFile", label: "File or book number", type: "text", max: 40, hint: "If your passport has one. It is often on the last page." },
          {
            id: "passportIssued",
            label: "Date of issue",
            type: "date",
            date: "past",
            required: true,
            check: (v, a) => (v < text(a, "dateOfBirth") ? "This is before your date of birth." : undefined),
          },
          {
            id: "passportExpires",
            label: "Date of expiry",
            type: "date",
            required: true,
            check: (v, a) => {
              if (v <= text(a, "passportIssued")) return "Expiry must be after the date of issue.";
              if (v <= text(a, "departureDate")) return "This passport expires before your trip ends. Renew it first.";
            },
            warn: shortValidity,
          },
          { id: "passportEcr", label: "Emigration check status (ECR)", type: "select", when: is("passportCountry", "IN"), options: [["ecnr", "Emigration check not required (non-ECR)"], ["ecr", "Emigration check required (ECR)"]] },
        ],
      },
      {
        title: "Earlier passports",
        fields: [
          { id: "hasOldPassports", label: "Have you had a passport before this one?", type: "yesno", required: true },
          {
            id: "oldPassports",
            label: "Earlier passports",
            type: "list",
            itemName: "passport",
            required: true,
            when: yes("hasOldPassports"),
            fields: [
              { id: "number", label: "Passport number", type: "text", format: "document", required: true },
              { id: "country", label: "Issuing country", type: "country", required: true },
              { id: "issued", label: "Date of issue", type: "date", date: "past" },
              { id: "expires", label: "Date of expiry", type: "date" },
            ],
          },
          ...ask("passportLost", "Has a passport of yours ever been lost or stolen?", "Passport number, when and where it happened, and any police report"),
          upload("oldPassportFiles", "Copies of earlier passports", { when: yes("hasOldPassports") }),
          upload("lostPassportFiles", "Police report for the lost or stolen passport", { when: yes("passportLost") }),
        ],
      },
    ],
  },
  {
    id: "contact",
    title: "Contact and address",
    groups: [
      {
        title: "Phone and email",
        fields: [
          { id: "mobile", label: "Mobile number", type: "tel", required: true, hint: "With country code, like +91 98765 43210." },
          { id: "otherPhone", label: "Home or other phone", type: "tel" },
          { id: "contactEmail", label: "Email", type: "email", required: true },
          { id: "previousContacts", label: "Other phone numbers and emails used in the last 5 years", type: "textarea" },
          {
            id: "socialMedia",
            label: "Social media accounts",
            type: "list",
            itemName: "account",
            hint: "Accounts used in the last 5 years.",
            fields: [
              { id: "platform", label: "Platform", type: "text", required: true },
              { id: "handle", label: "Username", type: "text", required: true },
            ],
          },
        ],
      },
      {
        title: "Home address",
        fields: [
          ...address("home", { required: true }),
          { id: "homeSince", label: "Living here since", type: "date", date: "past" },
          { id: "homeOwnership", label: "Home is", type: "select", options: [["owned", "Owned by you"], ["rented", "Rented"], ["family", "Owned by family"], ["employer", "Provided by employer"], ["other", "Other"]] },
          { id: "mailingSame", label: "Is your postal address the same?", type: "yesno", required: true },
          ...address("mailing", { required: true, when: is("mailingSame", "no") }),
          {
            id: "previousAddresses",
            label: "Other addresses in the last 10 years",
            type: "list",
            itemName: "address",
            fields: [
              { id: "address", label: "Full address", type: "text", required: true, max: 300 },
              { id: "country", label: "Country", type: "country", required: true },
              { id: "from", label: "From", type: "date", date: "past" },
              { id: "to", label: "To", type: "date", date: "past" },
            ],
          },
          upload("addressFiles", "Proof of address", { hint: "For example a utility bill, rent agreement or bank letter." }),
        ],
      },
      {
        title: "Residence outside your country of nationality",
        fields: [
          { id: "livesAbroad", label: "Do you live in a country other than your nationality?", type: "yesno", required: true },
          { id: "residencePermitType", label: "Residence permit or visa type", type: "text", required: true, when: yes("livesAbroad") },
          { id: "residencePermitNumber", label: "Permit number", type: "text", max: 40, required: true, when: yes("livesAbroad") },
          { id: "residencePermitExpires", label: "Permit valid until", type: "date", when: yes("livesAbroad") },
          upload("residenceFiles", "Residence permit or visa", { when: yes("livesAbroad") }),
        ],
      },
      {
        title: "Emergency contact",
        fields: [
          { id: "emergencyName", label: "Full name", type: "text", required: true },
          { id: "emergencyRelation", label: "Relationship to you", type: "text", required: true },
          { id: "emergencyPhone", label: "Phone", type: "tel", required: true },
          { id: "emergencyEmail", label: "Email", type: "email" },
          { id: "emergencyAddress", label: "Address", type: "textarea" },
        ],
      },
    ],
  },
  {
    id: "family",
    title: "Family",
    groups: [
      { title: "Father", fields: parent("father", "Father") },
      { title: "Mother", fields: parent("mother", "Mother") },
      {
        title: "Spouse or partner",
        when: is("maritalStatus", ...HAS_SPOUSE),
        whenHidden:
          "To fill this in, set your marital status to Married, Separated or Civil partnership on the Personal details page.",
        fields: [
          { id: "spouseGivenNames", label: "First name", type: "text", format: "name", required: true },
          { id: "spouseSurname", label: "Last name", type: "text", format: "name" },
          { id: "spouseMaidenName", label: "Last name at birth", type: "text", format: "name" },
          { id: "spouseDateOfBirth", label: "Date of birth", type: "date", date: "past", required: true },
          { id: "spouseBirthPlace", label: "City of birth", type: "text" },
          { id: "spouseBirthCountry", label: "Country of birth", type: "country" },
          { id: "spouseNationality", label: "Nationality", type: "country", required: true },
          { id: "spousePassport", label: "Passport number", type: "text", format: "document" },
          { id: "spouseOccupation", label: "Occupation", type: "text" },
          { id: "spousePhone", label: "Phone", type: "tel" },
          { id: "marriageDate", label: "Date of marriage", type: "date", date: "past" },
          { id: "marriagePlace", label: "Place of marriage", type: "text" },
          { id: "spouseAddress", label: "Address, if different from yours", type: "textarea" },
          upload("marriageFiles", "Marriage or partnership certificate"),
        ],
      },
      {
        title: "Former spouse",
        when: is("maritalStatus", ...HAD_SPOUSE),
        fields: [
          { id: "formerSpouseName", label: "Full name", type: "text", required: true },
          { id: "formerSpouseDateOfBirth", label: "Date of birth", type: "date", date: "past" },
          { id: "formerSpouseNationality", label: "Nationality", type: "country" },
          { id: "formerMarriageDate", label: "Date of marriage", type: "date", date: "past" },
          { id: "marriageEnded", label: "Date the marriage ended", type: "date", date: "past" },
          { id: "marriageEndedHow", label: "How and where it ended", type: "text" },
          upload("marriageEndedFiles", "Divorce papers or death certificate"),
        ],
      },
      {
        title: "Brothers and sisters",
        fields: [
          { id: "brothers", label: "Brothers", type: "list", itemName: "brother", fields: RELATIVE },
          { id: "sisters", label: "Sisters", type: "list", itemName: "sister", fields: RELATIVE },
        ],
      },
      {
        title: "Parent or guardian",
        hint: "Needed because the applicant is under 18.",
        when: isMinor,
        fields: [
          { id: "guardianName", label: "Full name", type: "text", required: true },
          { id: "guardianRelation", label: "Relationship to the applicant", type: "text", required: true },
          { id: "guardianNationality", label: "Nationality", type: "country", required: true },
          { id: "guardianPhone", label: "Phone", type: "tel", required: true },
          { id: "guardianEmail", label: "Email", type: "email" },
          { id: "guardianAddress", label: "Address, if different", type: "textarea" },
        ],
      },
      {
        title: "Children and EU family",
        fields: [
          { id: "hasChildren", label: "Do you have children?", type: "yesno", required: true },
          {
            id: "children",
            label: "Children",
            type: "list",
            itemName: "child",
            required: true,
            when: yes("hasChildren"),
            fields: [
              { id: "name", label: "Full name", type: "text", required: true },
              { id: "dateOfBirth", label: "Date of birth", type: "date", date: "past", required: true },
              { id: "birthPlace", label: "Place of birth", type: "text" },
              { id: "nationality", label: "Nationality", type: "country", required: true },
              { id: "passport", label: "Passport number", type: "text", format: "document" },
            ],
          },
          { id: "euFamily", label: "Are you a family member of an EU, EEA, Swiss or UK citizen?", type: "yesno" },
          { id: "euFamilyName", label: "Their full name", type: "text", required: true, when: yes("euFamily") },
          { id: "euFamilyDateOfBirth", label: "Their date of birth", type: "date", date: "past", when: yes("euFamily") },
          { id: "euFamilyNationality", label: "Their nationality", type: "country", required: true, when: yes("euFamily") },
          { id: "euFamilyDocument", label: "Their passport or ID number", type: "text", max: 40, when: yes("euFamily") },
          { id: "euFamilyRelation", label: "Your relationship to them", type: "text", required: true, when: yes("euFamily") },
          upload("childrenFiles", "Children's birth certificates or passports", { when: yes("hasChildren") }),
          upload("euFamilyFiles", "Proof of your relationship and their ID", { when: yes("euFamily") }),
        ],
      },
      {
        title: "Other family members",
        hint: "Anyone else in your family, such as grandparents, uncles, aunts, cousins or in-laws.",
        fields: [
          {
            id: "otherFamily",
            label: "Family members",
            type: "list",
            itemName: "family member",
            fields: [
              { id: "relation", label: "Relationship to you", type: "text", required: true, hint: "For example grandmother, uncle or cousin." },
              ...RELATIVE,
            ],
          },
        ],
      },
    ],
  },
  {
    id: "work",
    title: "Work and education",
    groups: [
      {
        title: "Current situation",
        fields: [
          {
            id: "workStatus",
            label: "What do you do now?",
            type: "select",
            required: true,
            options: [
              ["employed", "Employed"],
              ["self-employed", "Self-employed or business owner"],
              ["government", "Government service"],
              ["student", "Student"],
              ["homemaker", "Homemaker"],
              ["retired", "Retired"],
              ["unemployed", "Not working"],
              ["child", "Child, not in school"],
              ["other", "Other"],
            ],
          },
          { id: "workStatusOther", label: "Describe your situation", type: "text", required: true, when: is("workStatus", "other") },
          {
            id: "notWorkingReason",
            label: "Reason for not working",
            type: "textarea",
            required: true,
            hint: "For example looking for a job, taking a break, health, or caring for family.",
            when: is("workStatus", "unemployed"),
          },
          upload("pensionFiles", "Pension papers or proof of retirement", { when: is("workStatus", "retired") }),
          upload("situationFiles", "Supporting documents", { when: is("workStatus", "homemaker", "unemployed", "child", "other") }),
        ],
      },
      {
        title: "Current employer or business",
        when: is("workStatus", ...EMPLOYED),
        fields: [
          { id: "employerName", label: "Employer or business name", type: "text", required: true },
          { id: "jobTitle", label: "Job title", type: "text", required: true },
          { id: "jobDepartment", label: "Department", type: "text" },
          { id: "jobSince", label: "Working here since", type: "date", date: "past", required: true },
          { id: "monthlySalary", label: "Monthly income, with currency", type: "text", required: true, hint: "For example INR 85,000." },
          { id: "employerPhone", label: "Work phone", type: "tel" },
          { id: "employerEmail", label: "Work email", type: "email" },
          { id: "businessRegistration", label: "Business registration or GST number", type: "text", max: 40, when: is("workStatus", "self-employed") },
          ...address("employer", { required: true }),
          { id: "jobDuties", label: "What does your job involve?", type: "textarea" },
        ],
      },
      {
        title: "Proof of employment",
        hint: "For example your employment certificate, offer letter, joining letter, recent payslips or leave approval.",
        when: is("workStatus", "employed", "government"),
        fields: [
          { id: "employmentFiles", label: "Proof of employment", type: "files", fileTypes: PAPERS },
        ],
      },
      {
        title: "Business papers",
        hint: "For example your business registration, tax returns, bank statements, licences or accounts.",
        when: is("workStatus", "self-employed"),
        fields: [
          {
            id: "businessFiles",
            label: "Business papers",
            type: "files",
            fileTypes: PAPERS,
          },
        ],
      },
      {
        title: "Current school or university",
        when: is("workStatus", "student"),
        fields: [
          { id: "currentSchool", label: "Name", type: "text", required: true },
          { id: "currentCourse", label: "Course or class", type: "text", required: true },
          { id: "currentSchoolPhone", label: "Phone", type: "tel" },
          { id: "currentSchoolAddress", label: "Address", type: "textarea", required: true },
        ],
      },
      {
        title: "Student documents",
        when: is("workStatus", "student"),
        fields: [
          { id: "feeReceiptFiles", label: "Fee payment receipts", type: "files", fileTypes: PAPERS },
          { id: "studentIdFiles", label: "Student ID card", type: "files", fileTypes: PAPERS },
          { id: "studentOtherFiles", label: "Other student documents", type: "files", fileTypes: PAPERS },
        ],
      },
      {
        title: "Work history",
        fields: [
          {
            id: "previousJobs",
            label: "Jobs in the last 5 years",
            type: "list",
            itemName: "job",
            hint: "Leave out your current job.",
            fields: [
              { id: "employer", label: "Employer", type: "text", required: true },
              { id: "title", label: "Job title", type: "text", required: true },
              { id: "from", label: "From", type: "date", date: "past", required: true },
              { id: "to", label: "To", type: "date", date: "past", required: true, check: (v, _a, row) => (row.from && v < row.from ? "Must be on or after the start date." : undefined) },
              { id: "address", label: "Employer address and phone", type: "text", max: 300 },
              { id: "supervisor", label: "Supervisor", type: "text" },
            ],
          },
          upload("experienceFiles", "Experience or relieving letters"),
        ],
      },
      {
        title: "Education",
        fields: [
          {
            id: "educationLevel",
            label: "Highest level completed",
            type: "select",
            required: true,
            options: [
              ["none", "None"],
              ["primary", "Primary school"],
              ["secondary", "Secondary school"],
              ["diploma", "Diploma or vocational"],
              ["bachelor", "Bachelor's degree"],
              ["master", "Master's degree"],
              ["doctorate", "Doctorate"],
            ],
          },
          {
            id: "education",
            label: "Schools and universities attended",
            type: "list",
            itemName: "school",
            fields: [
              { id: "name", label: "Name", type: "text", required: true },
              { id: "course", label: "Course or qualification", type: "text" },
              { id: "place", label: "City and country", type: "text" },
              { id: "from", label: "From", type: "date", date: "past" },
              { id: "to", label: "To", type: "date" },
            ],
          },
          upload("educationFiles", "Degree certificates and mark sheets"),
        ],
      },
      {
        title: "Service and memberships",
        fields: [
          ...ask("militaryService", "Have you served in a military, police or security organisation?", "Country, branch, rank, role and dates"),
          ...ask("specialTraining", "Do you have training in firearms, explosives, or nuclear, biological or chemical materials?"),
          { id: "organisations", label: "Professional, social or charity organisations you belong to", type: "textarea" },
          upload("serviceFiles", "Service record or discharge papers", { when: yes("militaryService") }),
        ],
      },
    ],
  },
  {
    id: "finance",
    title: "Financial status",
    groups: [
      {
        title: "Income and savings",
        fields: [
          { id: "savings", label: "Savings, with currency", type: "text" },
          { id: "annualIncome", label: "Yearly income, with currency", type: "text" },
          { id: "otherIncome", label: "Other income", type: "text", hint: "For example rent, pension or investments." },
          { id: "monthlySpending", label: "Usual monthly spending, with currency", type: "text" },
          { id: "property", label: "Property or assets you own", type: "textarea" },
          upload("bankFiles", "Bank statements", { hint: "Usually the last 3 to 6 months." }),
          upload("incomeFiles", "Tax returns or proof of income"),
          upload("propertyFiles", "Property or investment papers"),
        ],
      },
    ],
  },
  {
    id: "history",
    title: "Travel history",
    groups: [
      {
        title: "Other travel",
        fields: [
          {
            id: "trips",
            label: "Countries visited in the last 5 years",
            type: "list",
            itemName: "trip",
            fields: [
              { id: "country", label: "Country", type: "country", required: true },
              { id: "from", label: "Arrived", type: "date", date: "past" },
              { id: "to", label: "Left", type: "date", date: "past" },
              { id: "purpose", label: "Purpose", type: "text" },
            ],
          },
          {
            id: "validVisas",
            label: "Valid visas and residence permits you hold",
            type: "list",
            itemName: "visa",
            hint: "Include every country.",
            fields: [
              { id: "country", label: "Country", type: "country", required: true },
              { id: "type", label: "Type", type: "text" },
              { id: "number", label: "Number", type: "text", max: 40 },
              { id: "expires", label: "Valid until", type: "date", required: true },
            ],
          },
          upload("validVisaFiles", "Copies of valid visas and entry stamps"),
        ],
      },
      {
        title: "Refusals and immigration problems",
        hint: "Answer for every country, not only this one.",
        fields: [
          ...ask("visaRefused", "Have you ever been refused a visa?", "Country, date, visa type and reason given"),
          ...ask("entryRefused", "Have you ever been refused entry at a border?", "Country, date and reason"),
          ...ask("visaCancelled", "Has a visa of yours ever been cancelled or revoked?", "Country, date and reason"),
          ...ask("deported", "Have you ever been deported, removed or told to leave a country?", "Country, date and reason"),
          ...ask("overstayed", "Have you ever overstayed a visa or broken its conditions?", "Country, dates and what happened"),
          upload("refusalFiles", "Refusal letters and related papers", { when: anyYes("visaRefused", "entryRefused", "visaCancelled", "deported", "overstayed") }),
        ],
      },
    ],
  },
  {
    id: "background",
    title: "Health and background",
    groups: [
      {
        title: "Health",
        fields: [
          ...ask("disability", "Do you need any assistance or accessibility support?", "What support do you need?"),
          ...ask("drugUse", "Have you ever been addicted to, or misused, drugs?"),
          { id: "vaccinations", label: "Vaccinations", type: "textarea", hint: "For example yellow fever, polio or COVID-19, with dates." },
          upload("vaccinationFiles", "Vaccination certificates"),
        ],
      },
      {
        title: "Legal and security questions",
        hint: "Visa offices ask everyone these questions. A wrong answer can lead to a refusal, so answer honestly.",
        fields: [
          ...ask("arrested", "Have you ever been arrested or convicted of any offence, in any country?", "Offence, country, date and outcome"),
          ...ask("pendingCase", "Are any charges or court cases pending against you?"),
          ...ask("drugTrafficking", "Have you ever been involved in making, selling or trafficking drugs?"),
          ...ask("humanTrafficking", "Have you ever been involved in human trafficking, smuggling or prostitution?"),
          ...ask("moneyLaundering", "Have you ever been involved in money laundering or fraud?"),
          ...ask("terrorism", "Have you ever supported, belonged to or taken part in a terrorist or extremist group?"),
          ...ask("warCrimes", "Have you ever taken part in genocide, torture, war crimes or other human rights abuses?"),
          ...ask("falseInformation", "Have you ever given false information or documents for a visa?"),
          ...ask("illegalWork", "Have you ever worked abroad without permission?"),
          upload("policeFiles", "Police clearance certificate"),
          upload("courtFiles", "Court or police papers", { when: anyYes("arrested", "pendingCase") }),
        ],
      },
    ],
  },
];

/** Everything an application holds. */
export const SECTIONS: Section[] = [...TRIP_SECTIONS, ...PROFILE_SECTIONS];

const PROFILE_IDS = new Set(PROFILE_SECTIONS.map((section) => section.id));

/** Whether a section comes from the traveller's profile. */
export const isFromProfile = (section: { id: string }) => PROFILE_IDS.has(section.id);
