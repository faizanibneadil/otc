// Any pair must be fine to be called by: no looks, no insults, no animals that are one in Urdu or
// Hindi (owl, donkey, dog, pig, monkey)

const MOODS =
  `Brave Breezy Bright Bubbly Calm Cheerful Chill Clever Cosmic Cozy Curious Daring Dreamy
  Eager Epic Fancy Friendly Gentle Gleeful Golden Happy Honest Jazzy Jolly Joyful Kind Lively Lucky
  Magic Mellow Merry Mighty Neat Nimble Noble Peaceful Playful Polite Proud Quick Quiet Royal Shiny
  Sleepy Smiling Snappy Sparkly Speedy Sunny Swift Tidy Wise Witty Zesty`.split(/\s+/)

const ANIMALS = `Alpaca Badger Beaver Bison Bunny Butterfly Camel Cheetah Cricket Deer Dolphin Dove
  Duckling Eagle Falcon Finch Firefly Flamingo Fox Gazelle Giraffe Hamster Hawk Hedgehog Heron Ibex
  Jaguar Kiwi Koala Ladybug Lemur Leopard Lion Llama Lynx Markhor Meerkat Otter Panda Panther Parrot
  Peacock Penguin Puffin Rabbit Raccoon Robin Seahorse Seal Sparrow Squirrel Starfish Swan Tiger
  Toucan Turtle Walrus Whale Zebra`.split(/\s+/)

const pick = (words: string[]) => words[Math.floor(Math.random() * words.length)]

/** A name like "Sleepy Panda". There are about 3,000, so it can be taken already. */
export const randomName = () => `${pick(MOODS)} ${pick(ANIMALS)}`
