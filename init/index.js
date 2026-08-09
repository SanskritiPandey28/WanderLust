const mongoose = require("mongoose");
const Listing = require("../models/listing"); // ✅ fixed path
const initData = require("./data"); // ✅ added import

const MONGO_URL = "mongodb://127.0.0.1:27017/wanderlust";

async function main() {
  await mongoose.connect(MONGO_URL);
}

main()
  .then(() => {
    console.log("connected to DB");
  })
  .catch((err) => {
    console.log(err);
  });

async function initDB() {
  await Listing.deleteMany({});
  initData.data= initData.data.map((obj)=>({
    ...obj, owner: "6a575a7302c461b6d4ce00c5"
  }))
  await Listing.insertMany(initData.data);
  console.log("data initialized");
}

initDB();