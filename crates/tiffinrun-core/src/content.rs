//! The words of the game: families on the pickup round, offices in the delivery run, notes
//! tucked into tiffins, the recipe book and the daily challenges.

pub const FAMILIES: &[&str] = &[
    "Kulkarni", "Shah", "Iyer", "D'Souza", "Patil", "Khan", "Mehta", "Joshi", "Pillai", "Desai", "Rao",
    "Fernandes", "Gupta", "Naik", "Sheikh", "Bhosale", "Menon", "Sawant", "Parekh", "Bose", "Gokhale",
    "Mistry", "Chavan", "Pinto",
];

pub const OFFICES: &[&str] = &[
    "Sea View Chambers", "Mill Lane Office", "Fort House", "Lotus Court", "Bank Street No. 4", "Tilak Bhavan",
    "Ganesh Trading", "Hira Textiles", "Asha Printing", "Sagar Insurance", "Pearl Chambers", "Kohinoor Mills",
    "Marine Plaza", "Flora Court", "Ballard Estate 7", "Jeevan Building", "Old Customs House", "Kala Ghoda Studio",
];

/// The Western line, north to south. The round starts at the first station and ends at the
/// last; boxes for the stations in between are handed to the team waiting there.
pub const LINE: &[&str] = &["Borivali", "Malad", "Andheri", "Bandra", "Dadar", "Grant Road", "Churchgate"];

/// Destination codes painted on the tiffin lids, and the station each one is for.
pub fn station_of(code: char) -> &'static str {
    match code {
        'B' => "Bandra",
        'D' => "Dadar",
        'G' => "Grant Road",
        _ => "Churchgate",
    }
}

/// Notes tucked into tiffins, one found on each good day. (From families to whoever opens the box.)
pub const NOTES: &[(&str, &str)] = &[
    ("Aai", "Eat the whole thing. I will know if you don't."),
    ("Riya, age 7", "I drew you a cat. It is a tiger actually."),
    ("Mrs Iyer", "Extra curd today. The heat is terrible, drink water."),
    ("Papa", "Good luck with the meeting. You are better prepared than they are."),
    ("Aaji", "The pickle is from last year's mangoes. Don't share it."),
    ("Kabir", "Sorry I finished the biscuits. There is a chikki instead."),
    ("Mrs D'Souza", "Happy anniversary. Come home early, there is cake."),
    ("Neha", "Your exam results come tomorrow. Whatever they are, we are proud."),
    ("Amma", "I put less salt. The doctor said so, so don't complain."),
    ("Dev", "Cricket at six. Bring the good bat."),
    ("Mrs Patil", "Thank you for always being on time. Nobody else is."),
    ("Zoya", "Day 1 at the new job! You will be great."),
    ("Mummy", "The rotis are soft today. Yesterday was the gas, not me."),
    ("Mr Mehta", "Please return the steel box this time. That is the third one."),
    ("Anika", "I learned to tie my shoes. Both of them."),
    ("Aai", "It is raining hard. Take an auto home, I will pay."),
    ("Mrs Shah", "Diwali sweets inside. Count them, there should be six."),
    ("Rohan", "I fixed the radio. It only plays one station now."),
    ("Nani", "When I was your age I walked to work. Eat slowly."),
    ("Mrs Khan", "Eid Mubarak. The sheer khurma is for the whole office."),
    ("Ishaan", "Our team won! I scored the second goal."),
    ("Mrs Pillai", "Banana chips from home, the ones you like."),
    ("Didi", "Mum doesn't know I added the chocolate. Don't tell."),
    ("Mr Joshi", "Remember to call your father on his birthday. Today."),
    ("Meera", "I got the scholarship!! Call me at lunch."),
    ("Mrs Fernandes", "Sorpotel today, it tastes better on day two."),
    ("Arjun", "The puppy chewed your slipper. Only one."),
    ("Aai", "Your first salary. Buy something for yourself, not for us."),
    ("Mrs Rao", "Lemon rice and the good papad. Smile, it's Friday."),
    ("Tara", "I made the chutney myself. It is very green."),
    ("Mr Gupta", "The doctor said the knee is fine. Stop worrying about me."),
    ("Bunty", "There is a frog drawing under the roti. Ribbit."),
    ("Mrs Naik", "Fish curry, no bones, I checked twice."),
    ("Kavya", "I am learning the harmonium. The neighbours are learning patience."),
    ("Mrs Desai", "Ganpati is coming home this week. Leave work on time."),
    ("Papa", "Retired today after 34 years. Lunch with you tomorrow?"),
    ("Sana", "I passed my driving test on the second try."),
    ("Mrs Bose", "Mishti doi for dessert. Keep it upright!"),
    ("Aaji", "Your grandfather carried a tiffin like this every day. Be proud."),
    ("Everyone at home", "Thank you, dabbawala. Forty years, never once late."),
];

/// The recipe book, one dish found every few good days.
pub const RECIPES: &[(&str, &str)] = &[
    ("Kanda poha", "Flattened rice with onion, peanuts, curry leaves and a squeeze of lime."),
    ("Varan bhaat", "Plain yellow dal on rice with a spoon of ghee: Mumbai's comfort food."),
    ("Thepla", "Spiced fenugreek flatbreads that keep for days. Every Gujarati tiffin has some."),
    ("Misal pav", "Sprouted moth bean curry, crunchy farsan on top, soft pav on the side."),
    ("Aloo paratha", "Flatbread stuffed with spiced potato, with butter and pickle."),
    ("Bhindi masala", "Okra fried dry with onion and amchur, so it stays crisp till lunch."),
    ("Rajma chawal", "Red kidney beans in a slow tomato gravy, over rice."),
    ("Sabudana khichdi", "Sago pearls with potato and peanuts, made on fasting days."),
    ("Kadhi chawal", "Yogurt and gram flour curry, sweet and sour, with rice."),
    ("Usal", "Sprouted beans cooked with coconut and goda masala."),
    ("Pav bhaji", "Mashed vegetable curry with butter-toasted pav. Saved for Saturdays."),
    ("Puran poli", "Sweet flatbread filled with chana dal and jaggery, for festival days."),
];

pub struct Challenge {
    pub name: &'static str,
    pub blurb: &'static str,
    /// Extra obstacles in the delivery run, 0..1.
    pub crowd: f64,
    /// Rain: puddles and a slower ride.
    pub rain: bool,
    /// Extra homes on the pickup round.
    pub extra_homes: usize,
    /// Faster sorting.
    pub fast_sort: bool,
}

pub const CHALLENGES: &[Challenge] = &[
    Challenge { name: "Ganesh festival crowds", blurb: "Processions on every road. Keep your head.", crowd: 0.8, rain: false, extra_homes: 0, fast_sort: false },
    Challenge { name: "Monsoon flood", blurb: "Knee-deep puddles and a slow ride.", crowd: 0.2, rain: true, extra_homes: 0, fast_sort: false },
    Challenge { name: "Wedding season", blurb: "Three extra homes ordered lunch today.", crowd: 0.3, rain: false, extra_homes: 3, fast_sort: false },
    Challenge { name: "Platform rush", blurb: "The train is crowded: sort twice as fast.", crowd: 0.2, rain: false, extra_homes: 0, fast_sort: true },
    Challenge { name: "Cricket final", blurb: "Everyone left early. Empty roads, busy homes.", crowd: 0.0, rain: false, extra_homes: 2, fast_sort: true },
    Challenge { name: "Strike day", blurb: "No autos, but handcarts everywhere.", crowd: 0.6, rain: false, extra_homes: 1, fast_sort: false },
];
