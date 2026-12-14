// Checks for a US shipping address, shared by the partner form (in the browser) and its API route,
// so a bad address is stopped before it is saved and the person sees why.

export const US_STATES: { code: string; name: string }[] = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'],
  ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['FL', 'Florida'],
  ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'],
  ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'],
  ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'],
  ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'], ['NH', 'New Hampshire'],
  ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'], ['NC', 'North Carolina'], ['ND', 'North Dakota'],
  ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'],
  ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'],
  ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'],
  ['WY', 'Wyoming'],
].map(([code, name]) => ({ code, name }))

/** Accepts a state code ("OH") or its full name ("Ohio"), any case. Returns the code, or null. */
export function normalizeUsState(value: string): string | null {
  const v = value.trim().toLowerCase()
  const found = US_STATES.find((s) => s.code.toLowerCase() === v || s.name.toLowerCase() === v)
  return found ? found.code : null
}

export interface UsAddressInput {
  line1: string
  city: string
  state: string
  postalCode: string
}

export type UsAddressErrors = Partial<Record<keyof UsAddressInput, string>>

/** Empty object when the address looks complete; otherwise one plain message per field. */
export function checkUsAddress(a: UsAddressInput): UsAddressErrors {
  const errors: UsAddressErrors = {}
  // A street address starts with the house number, then the street name: "123 W Wayne St".
  if (!/^\d+[A-Za-z]?(-\d+)?\s+\S.{1,}$/.test(a.line1.trim())) {
    errors.line1 = 'Enter the house number and street, for example 123 W Wayne St.'
  }
  if (!/^[A-Za-z][A-Za-z .'-]{1,}$/.test(a.city.trim())) errors.city = 'Enter the city.'
  if (!normalizeUsState(a.state)) errors.state = 'Choose the state.'
  if (!/^\d{5}(-\d{4})?$/.test(a.postalCode.trim())) errors.postalCode = 'Enter a 5-digit ZIP code, for example 45805.'
  return errors
}
