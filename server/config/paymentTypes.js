// server/config/paymentTypes.js
// Canonical payment-type configuration.
// The server ALWAYS derives the final amount from this file;
// any amount sent by the client is ignored.

const PAYMENT_TYPES = {
  rent: {
    label: 'Monthly Rent Payment',
    amount: 1100,
  },
  reservation: {
    label: 'Room Reservation Fee',
    amount: 500,
  },
};

module.exports = PAYMENT_TYPES;

