// Any pair must be fine to be called by: nothing about looks, no slang (beaver, raccoon), no animals
// used to mock people, also in Urdu and Hindi (whale, camel, fox, owl, donkey, dog, pig, monkey)

const MOODS =
  `Brave Breezy Bright Bubbly Calm Cheerful Chill Clever Cosmic Cozy Curious Daring Dreamy
  Eager Epic Fancy Friendly Gentle Gleeful Golden Happy Honest Jazzy Jolly Joyful Kind Lively Lucky
  Magic Mellow Merry Mighty Neat Nimble Noble Peaceful Playful Polite Proud Quick Quiet Royal Shiny
  Sleepy Smiling Snappy Sparkly Speedy Sunny Swift Tidy Wise Witty Zesty`.split(/\s+/)

const ANIMALS = `Alpaca Badger Bison Bunny Butterfly Cheetah Cricket Deer Dolphin Dove
  Duckling Eagle Falcon Finch Firefly Flamingo Gazelle Giraffe Hamster Hawk Hedgehog Heron Ibex
  Jaguar Kiwi Koala Ladybug Lemur Leopard Lion Llama Lynx Markhor Meerkat Otter Panda Panther Parrot
  Peacock Penguin Puffin Rabbit Robin Seahorse Seal Sparrow Squirrel Starfish Swan Tiger
  Toucan Turtle Zebra`.split(/\s+/)

const PLACES =
  `Balcony Bazaar Beach Bridge Cafe Campfire Canyon Castle Corner Cottage Courtyard Cove
  Garden Harbor Island Lagoon Library Lighthouse Lounge Meadow Oasis Orchard Park Patio Pavilion
  Rooftop Station Studio Terrace Treehouse Valley Village`.split(/\s+/)

const pick = (words: string[]) => words[Math.floor(Math.random() * words.length)]

/** A name like "Sleepy Panda". There are about 2,900, so it can be taken already. */
export const randomName = () => `${pick(MOODS)} ${pick(ANIMALS)}`

/** A room's name, like "Sunny Garden". Places, so that nobody takes it for a person in the room. */
export const randomRoomName = () => `${pick(MOODS)} ${pick(PLACES)}`
