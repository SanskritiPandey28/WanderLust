const Listing = require("../models/listing");

const CATEGORY_FILTERS = {
  Trending: /\b(trending|popular|luxur\w*|retreat|paradise|oasis)\b/i,
  Rooms: /\b(room|rooms|loft|apartment|suite|studio|penthouse|brownstone)\b/i,
  "Iconic Cities": /\b(city|cities|downtown|urban|new york|los angeles|boston|tokyo|amsterdam|miami|florence|dubai|paris|london)\b/i,
  Mountains: /\b(mountain|mountains|alps|rockies|aspen|banff|verbier|chalet|peak)\b/i,
  Castles: /\b(castle|castles|fort|palace|chateau|manor|royalty)\b/i,
  "Amazing Pools": /\b(pool|pools|swimming|infinity pool)\b/i,
  Camping: /\b(camp|camping|tent|tents|glamping|safari|bonfire)\b/i,
  Farms: /\b(farm|farms|barn|ranch|countryside|vineyard|vineyards)\b/i,
  Arctic: /\b(arctic|snow|ice|glacier|polar|winter|ski|ski-in|ski-out)\b/i,
  Domes: /\b(dome|domes|igloo|geodesic|yurt)\b/i,
  Boats: /\b(boat|boats|yacht|houseboat|ship|sail|cruise|ferry)\b/i,
};

module.exports.index = async (req, res) => {
  const rawCategory =
    typeof req.query.category === "string" ? req.query.category.trim() : "";
  const activeCategory = Object.prototype.hasOwnProperty.call(
    CATEGORY_FILTERS,
    rawCategory
  )
    ? rawCategory
    : "";

  const filterQuery = activeCategory
    ? {
        $or: [
          { title: CATEGORY_FILTERS[activeCategory] },
          { description: CATEGORY_FILTERS[activeCategory] },
          { location: CATEGORY_FILTERS[activeCategory] },
          { country: CATEGORY_FILTERS[activeCategory] },
        ],
      }
    : {};

  const allListings = await Listing.find(filterQuery);
  res.render("index.ejs", { allListings, activeCategory });
};

module.exports.renderNewForm = async (req,res)=>{
res.render("new.ejs");
};

module.exports.showListing = async(req,res)=>{
    let {id} = req.params;
    const listing  = await Listing.findById(id)
    .populate({path: "reviews",
      populate:{
        path: "author"}
    })
    .populate("owner");;
    if(!listing){
      req.flash("error", "Listing does not exists");
      res.redirect("/listing");
    }
    console.log(listing);
    res.render("show.ejs",{listing});
  };

module.exports.createListing = async(req,res,next)=>{
  console.log("REQ.FILE:", req.file);
  let url = req.file.path;
  let filename = req.file.filename;
  
    const newListing =  new Listing (req.body.listing);
newListing.owner= req.user._id;
newListing.image = {url,filename};
 await newListing.save();
 req.flash("success", "New Listing Created!");
 res.redirect("/listings");
  
};

module.exports.renderEditForm = async(req,res)=>{
  let {id} = req.params;
  const listing  = await Listing.findById(id);
  if(!listing){
      req.flash("error", "Listing does not exists");
      res.redirect("/listing");
    }

    let originalImageUrl = listing.image.url;
      originalImageUrl = originalImageUrl.replace("/upload", "/upload/h_300, w_250")
  res.render("edit.ejs",{listing,originalImageUrl});
};

module.exports.updateListings = async(req,res)=>{
 
 
  let {id} = req.params;
  let listing = await Listing.findByIdAndUpdate(id,{...req.body.listing});
  if(typeof req.file !="undefined" ){
  
   let url = req.file.path;
    let filename = req.file.filename;
  listing.image = {url, filename};
  await listing.save();
  }
 
  req.flash("success", "Listing Updated!");
  res.redirect(`/listings/${id}`);
};

module.exports.destroyListing = async(req,res)=>{
let {id} = req.params;
let deletedListing =  await Listing.findByIdAndDelete(id);
console.log(deletedListing);
req.flash("success", "Listing Deleted!");
  res.redirect("/listings");
};
