// Demo-mode script. Clearly labelled SIMULATED in the UI: no real ASL video,
// no API call, no credits used. One turn is deliberately low-confidence so
// judges see the repair flow without needing to sign.
window.COUNTERSIGN_MOCK = {
  pharmacy: {
    label: "Pharmacy counter",
    signerTurns: [
      { text: "Hi, I need to refill my prescription. It should be ready today.", conf01: 0.91 },
      { text: "I take it twice a day, morning and night. Is that still right?", conf01: 0.42 }, // triggers repair
      { text: "Thank you. What time do you close tonight?", conf01: 0.88 },
    ],
    staffQuickReplies: [
      "Your refill is ready. The total is twelve dollars.",
      "Yes — one tablet in the morning and one at night, with food.",
      "We close at nine tonight.",
      "Please show me your insurance card.",
    ],
  },
  clinic: {
    label: "Clinic front desk",
    signerTurns: [
      { text: "I have an appointment at ten thirty with Doctor Lee.", conf01: 0.9 },
      { text: "My insurance card is new this year.", conf01: 0.47 }, // triggers repair
      { text: "How long is the wait today?", conf01: 0.86 },
    ],
    staffQuickReplies: [
      "You are checked in. Please take a seat.",
      "Thank you, we have updated your insurance.",
      "The wait is about fifteen minutes.",
      "Please fill in this form.",
    ],
  },
  bank: {
    label: "Bank service counter",
    signerTurns: [
      { text: "My debit card stopped working yesterday.", conf01: 0.89 },
      { text: "Can I deposit this check into my savings?", conf01: 0.44 }, // triggers repair
      { text: "When will the new card arrive?", conf01: 0.87 },
    ],
    staffQuickReplies: [
      "I can order a replacement card for you now.",
      "Yes, the deposit will show tomorrow morning.",
      "The new card arrives in five business days.",
      "Please enter your PIN on the keypad.",
    ],
  },
  school: {
    label: "School office",
    signerTurns: [
      { text: "I want to enroll my daughter in third grade.", conf01: 0.9 },
      { text: "Which forms do I need to bring?", conf01: 0.45 }, // triggers repair
      { text: "Can I meet her teacher this week?", conf01: 0.85 },
    ],
    staffQuickReplies: [
      "Welcome! I can start the enrollment now.",
      "Please bring proof of address and her birth certificate.",
      "The teacher can meet Thursday afternoon.",
      "School starts at eight in the morning.",
    ],
  },
};
