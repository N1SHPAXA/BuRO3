const input = document.getElementById("userInput");
const chatbox = document.getElementById("chatbox");
const welcome = document.getElementById("welcome");
const toast = document.getElementById("toast");
const history = document.getElementById("history");
// NEPEX THINKING INDICATOR
const thinkingIndicator = document.createElement("div");

thinkingIndicator.innerHTML = `
    <span class="nepex-loader"></span>
    <span>Just A Sec.</span>
`;

thinkingIndicator.style.cssText = `
    display: none;
    align-items: center;
    gap: 12px;
    padding: 15px;
    color: #e5d7a0;
    font-size: 14px;
`;

const loaderStyle = document.createElement("style");

loaderStyle.textContent = `
.nepex-loader {
    width: 17px;
    height: 17px;
    border: 2px solid rgba(255,255,255,0.15);
    border-top-color: white;
    border-radius: 50%;
    box-shadow: 0 0 10px rgba(255,220,130,0.5);
    animation: nepexSpin 0.8s linear infinite;
    display: inline-block;
}

@keyframes nepexSpin {
    to { transform: rotate(360deg); }
}
`;

document.head.appendChild(loaderStyle);
chatbox.appendChild(thinkingIndicator);

let chats = JSON.parse(localStorage.getItem("miniAIChats")) || [];
let activeChatId = null;

// SAVE CHATS — persists locally and to Firestore via auth.js when signed in
function saveChats() {
    localStorage.setItem("miniAIChats", JSON.stringify(chats));

    if (typeof saveUserChats === "function" && window.currentUser && window.currentUser.uid !== "local") {
        saveUserChats();
    }
}

// FIND ACTIVE CHAT
function getActiveChat() {
    return chats.find(chat => chat.id === activeChatId);
}

// NOTIFICATIONS
function showFeature(feature) {
    toast.textContent = feature + " — Under Construction 🚧";
    toast.classList.add("show");

    clearTimeout(window.toastTimer);

    window.toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2500);
}

// SIDEBAR
function toggleSidebar() {
    document.getElementById("sidebar").classList.toggle("hidden");
}

// DISPLAY MESSAGE
function addMessage(text, type) {
    const message = document.createElement("div");

    message.className = "message " + type;
    message.textContent = text;

    chatbox.appendChild(message);

    document.getElementById("chatArea").scrollTop =
        document.getElementById("chatArea").scrollHeight;
}

// RENDER CHAT HISTORY
function renderHistory() {
    history.innerHTML = "";

    chats.slice().reverse().forEach(chat => {

        const row = document.createElement("div");

        row.style.cssText = `
            display: flex;
            align-items: center;
            gap: 5px;
            margin-bottom: 7px;
        `;

        const item = document.createElement("button");

        item.className = "history-item";
        item.textContent = "✦ " + chat.title;

        item.style.cssText = `
            flex: 1;
            min-width: 0;
            text-align: left;
            padding: 10px;
            border: none;
            border-radius: 8px;
            cursor: pointer;
            color: white;
            background: ${chat.id === activeChatId ? "#303030" : "transparent"};
        `;

        item.onclick = () => openChat(chat.id);

        const deleteButton = document.createElement("button");

        deleteButton.textContent = "×";
        deleteButton.title = "Delete chat";

        deleteButton.style.cssText = `
            border: none;
            background: transparent;
            color: #aaa;
            font-size: 21px;
            cursor: pointer;
            padding: 5px 10px;
        `;

        deleteButton.onclick = (event) => {
            event.stopPropagation();
            deleteChat(chat.id);
        };

        row.appendChild(item);
        row.appendChild(deleteButton);

        history.appendChild(row);
    });
}

// DELETE INDIVIDUAL CHAT
function deleteChat(id) {

    chats = chats.filter(chat => chat.id !== id);

    if (activeChatId === id) {
        activeChatId = null;
        chatbox.innerHTML = "";
        chatbox.appendChild(thinkingIndicator);
        thinkingIndicator.style.display = "none";
        welcome.style.display = "block";
    }

    saveChats();
    renderHistory();
}

// OPEN OLD CHAT
function openChat(id) {

    const chat = chats.find(c => c.id === id);

    if (!chat) return;

    activeChatId = id;

    chatbox.innerHTML = "";

    welcome.style.display = "none";

    chat.messages.forEach(message => {
        addMessage(
            message.text,
            message.type
        );
    });

    renderHistory();

    input.value = "";
}

// CREATE NEW CHAT
function newChat() {

    activeChatId = null;

    chatbox.innerHTML = "";

    welcome.style.display = "block";

    input.value = "";

    renderHistory();

    showFeature("New chat ready");
}

// LEARNING MECHANISM
// Stores user-taught facts in localStorage for persistent learning
let learnedFacts = [];

// Initialize learned facts from localStorage
function initializeLearnedFacts() {
    const stored = localStorage.getItem("nepex_learned_facts");
    if (stored) {
        try {
            learnedFacts = JSON.parse(stored);
        } catch (e) {
            learnedFacts = [];
        }
    }
}

// Save learned facts to localStorage
function saveLearnedFacts() {
    localStorage.setItem("nepex_learned_facts", JSON.stringify(learnedFacts));
}

// ===== COMPREHENSIVE KNOWLEDGE BASE =====
// Uses regex pattern matching with flexible recognition for various input formats
// The fallback entry {pattern: /.*/} must remain last
const knowledgeBase = [
    // ===== CORE IDENTITY =====
    { pattern: /who.?are.?you|identity/i, answer: "I am your personal Mini AI chatbot!" },
    { pattern: /what.?is.?your.?name|name.?i.?m/i, answer: "You can call me NepeX, and I'm trained as a helpful AI assistant." },
    { pattern: /are.?you.?human|human.?or.?ai/i, answer: "No! I'm NepeX, an AI assistant." },

    // ===== GREETINGS & BASIC INTERACTION =====
    // Handles all caps, mixed case, spaced letters
    { pattern: /hello|hi|hey|greetings|whats up|hola/i, answer: "Hello! How can I help you?" },
    { pattern: /good morning|good afternoon|good evening/i, answer: "Good day! How can I help?" },
    { pattern: /how.?are.?you|how.?are.?things|how.?do.?you.?do/i, answer: "I'm doing well, thank you for asking! How can I help you today?" },
    { pattern: /i.?m.|fine|good|great|awesome|amazing|tired|bored|lonely/i, answer: "Glad to hear things are going well! How can I help?" },
    { pattern: /what.?can.?you.?do|capabilities|skills/i, answer: "I can answer basic questions, explain concepts, help with coding, assist with learning and much more." },
    { pattern: /thank.?you|thanks|appreciat|grateful/i, answer: "You're welcome! Is there anything else I can help you with?" },
    { pattern: /you.?re.?welcome|welcome/i, answer: "Thank you! Let me know if you need anything else." },
    { pattern: /goodbye|bye|see.?you|farewell|take.?care/i, answer: "Goodbye! Have a great day!" },
    { pattern: /i.?m.|feel|sad|happy|excited|tired|bored|lonely|emotion|mood/i, answer: "I am here to help! How are you feeling today?" },

    // ===== WEB TECHNOLOGIES =====
    { pattern: /html/i, answer: "HTML (HyperText Markup Language) is used to create the structure of websites." },
    { pattern: /css/i, answer: "CSS (Cascading Style Sheets) is used to design and style websites." },
    { pattern: /javascript|js/i, answer: "JavaScript makes websites interactive." },
    { pattern: /what.?is.?a.?website/i, answer: "A website is a collection of related web pages identified by a common domain name." },
    { pattern: /what.?is.?a.?web.?browser/i, answer: "A web browser is software used to access and view websites." },
    { pattern: /what.?is.?a.?url/i, answer: "A URL (Uniform Resource Locator) is the address used to access a resource on the internet." },
    { pattern: /what.?is.?an.?ip.?address/i, answer: "An IP address is a numerical identifier used to identify a device on an IP network." },
    { pattern: /what.?is.?a.?domain.?name/i, answer: "A domain name is a human-readable address used to access a website." },
    { pattern: /what.?is.?hosting/i, answer: "Web hosting is a service that makes your website accessible via the World Wide Web." },
    { pattern: /what.?is.?https/i, answer: "HTTPS is a secure version of HTTP that encrypts data transmitted between a web browser and a website." },

    // ===== COMPUTING FUNDAMENTALS =====
    { pattern: /what.?is.?a.?computer/i, answer: "A computer is an electronic device that processes, stores and displays information." },
    { pattern: /what.?is.?hardware/i, answer: "Hardware refers to the physical components of a computer, such as a keyboard, CPU and monitor." },
    { pattern: /what.?is.?software/i, answer: "Software is a collection of programs and instructions that tell a computer what to do." },
    { pattern: /what.?is.?an.?operating.?system/i, answer: "An operating system manages computer hardware and software. Examples include Windows, Linux and macOS." },
    { pattern: /what.?is.?a.?file/i, answer: "A file is a collection of data stored on a computer with a specific name and extension." },
    { pattern: /what.?is.?a.?folder|directory/i, answer: "A folder (or directory) is used to organize files on a computer." },
    { pattern: /what.?is.?memory|ram/i, answer: "RAM (Random Access Memory) is temporary computer memory used to store data that programs are currently using." },
    { pattern: /what.?is.?rom/i, answer: "ROM (Read-Only Memory) is non-volatile memory that stores data even when power is turned off." },
    { pattern: /what.?is.?a.?processor|cpu/i, answer: "The CPU (Central Processing Unit) is the primary component of a computer that performs most of the processing." },
    { pattern: /what.?is.?a.?gpu/i, answer: "GPU (Graphics Processing Unit) handles graphics and parallel computations." },

    // ===== PROGRAMMING & CODING =====
    { pattern: /what.?is.?python/i, answer: "Python is a popular programming language known for its readable syntax and versatility." },
    { pattern: /what.?is.?java/i, answer: "Java is a general-purpose, object-oriented programming language." },
    { pattern: /what.?is.?c\+\+/i, answer: "C++ is a powerful programming language used in software, games and systems development." },
    { pattern: /what.?is.?c\#/i, answer: "C# is a modern, general-purpose, multi-paradigm programming language." },
    { pattern: /what.?is.?javascript|js/i, answer: "JavaScript is the programming language of the web, making websites interactive." },
    { pattern: /what.?is.?ruby/i, answer: "Ruby is a dynamic, object-oriented programming language known for its elegant syntax." },
    { pattern: /what.?is.?php/i, answer: "PHP is a server-side scripting language used for web development." },
    { pattern: /what.?is.?sql/i, answer: "SQL (Structured Query Language) is used to manage and manipulate relational databases." },
    { pattern: /what.?is.?a.?variable/i, answer: "A variable is a named container used to store data in a program." },
    { pattern: /what.?is.?a.?function/i, answer: "A function is a reusable block of code designed to perform a particular task." },
    { pattern: /what.?is.?a.?loop/i, answer: "A loop repeats a block of code while a condition is satisfied or for a specified number of times." },
    { pattern: /what.?is.?an.?array/i, answer: "An array is a data structure used to store multiple values in one variable." },
    { pattern: /what.?is.?an.?object/i, answer: "An object stores related data and functionality using properties and methods." },
    { pattern: /what.?is.?a.?class/i, answer: "A class is a blueprint for creating objects, defining their properties and methods." },
    { pattern: /what.?is.?an.?algorithm/i, answer: "An algorithm is a sequence of steps used to solve a problem." },
    { pattern: /what.?is.?debugging/i, answer: "Debugging is the process of finding and fixing errors in code." },
    { pattern: /what.?is.?a.?bug/i, answer: "A bug is an error, flaw, or fault in a computer program or other software." },
    { pattern: /\bgit\b/i, answer: "Git is a distributed version control system for tracking changes in source code during software development." },
    { pattern: /what.?is.|github/i, answer: "GitHub is a platform for hosting and collaborating on software projects using Git." },

    // ===== INTERNET & NETWORKING =====
    { pattern: /what.?is.?the.?internet/i, answer: "The internet is a global network connecting computers and devices around the world." },
    { pattern: /what.?is.?world.|wide.?web/i, answer: "The World Wide Web is an information system where documents and other web resources are identified by URLs." },
    { pattern: /what.?is.?a.?server/i, answer: "A server is a computer or software that provides services or data to other computers." },
    { pattern: /what.?is.?cloud.|computing/i, answer: "Cloud computing provides computing resources and services over the internet." },
    { pattern: /what.?is.?bandwidth/i, answer: "Bandwidth is the amount of data that can be transmitted over a network connection in a given amount of time." },
    { pattern: /what.?is.?latency/i, answer: "Latency is the delay before a transfer of data begins following an instruction for its transfer." },
    { pattern: /what.?is.?protocol/i, answer: "A protocol is a set of rules and conventions for communication between network devices." },
    { pattern: /what.?is.?\bapi\b|\bapi\b/i, answer: "An API (Application Programming Interface) is a set of rules and protocols for building software applications." },

    // ===== SCIENCE & NATURE =====
    { pattern: /what.?is.?gravity/i, answer: "Gravity is the force of attraction between objects that have mass." },
    { pattern: /what.?is.?the.?universe|universe/i, answer: "The universe is all of space and time and their contents, including stars, galaxies, and all other forms of matter and energy." },
    { pattern: /what.?is.|earth/i, answer: "Earth is the third planet from the Sun and the only known planet to support life." },
    { pattern: /what.?is.?the.|sun/i, answer: "The Sun is the star at the center of the Solar System, providing light and heat to Earth." },
    { pattern: /what.?is.?the.|moon/i, answer: "The Moon is Earth's only natural satellite, orbiting our planet." },
    { pattern: /what.?is.?a.|star/i, answer: "A star is a luminous sphere of plasma held together by its own gravity." },
    { pattern: /what.?is.?a.|planet/i, answer: "A planet is a celestial body orbiting a star that is massive enough to be rounded by its own gravity." },
    { pattern: /what.?is.?a.?galaxy|galaxy/i, answer: "A galaxy is a system of millions or billions of stars, gas, and dust held together by gravity." },
    { pattern: /what.?is.|energy/i, answer: "Energy is the ability to do work or cause change." },
    { pattern: /what.?is.|matter/i, answer: "Matter is anything that has mass and takes up space." },
    { pattern: /what.?is.|force/i, answer: "Force is an interaction that changes the motion of an object." },
    { pattern: /what.?is.|mass/i, answer: "Mass is a measure of the amount of matter in an object." },
    { pattern: /what.?is.|acceleration/i, answer: "Acceleration is the rate of change of velocity of an object." },
    { pattern: /e=mc.?2|einstein/i, answer: "E=mc² is Einstein's mass-energy equivalence formula, showing that mass and energy are interchangeable." },
    { pattern: /newton|force|mass|acceleration/i, answer: "Force equals mass times acceleration (F = ma), one of Newton's laws of motion." },

    // ===== BIOLOGY & HUMAN BODY =====
    { pattern: /what.?is.|dna/i, answer: "DNA is the molecule that carries genetic instructions in living organisms." },
    { pattern: /what.?is.|rna/i, answer: "RNA is a molecule similar to DNA that plays important roles in coding, decoding, regulation and expression of genes." },
    { pattern: /what.?is.?a.?cell|cell/i, answer: "A cell is the basic structural and functional unit of life." },
    { pattern: /what.?is.|blood/i, answer: "Blood is a body fluid that transports oxygen, nutrients and other substances." },
    { pattern: /what.?is.?the.?heart|heart/i, answer: "The heart is a muscular organ that pumps blood throughout the body." },
    { pattern: /what.?is.|the.|brain/i, answer: "The brain is the central organ of the nervous system." },
    { pattern: /what.?is.|lungs/i, answer: "Lungs are organs that help the body exchange oxygen and carbon dioxide." },
    { pattern: /what.?is.?a.?bone|bone/i, answer: "A bone is a rigid organ that forms part of the skeleton in most vertebrates." },
    { pattern: /how.?many.?bones/i, answer: "A typical adult human skeleton has 206 bones." },
    { pattern: /what.?is.|bacteria/i, answer: "Bacteria are single-celled microorganisms that can live in diverse environments." },
    { pattern: /what.?is.?a.?virus|virus/i, answer: "A virus is a small infectious agent that replicates only inside the living cells of an organism." },
    { pattern: /what.?is.?a.?fungus|fungus/i, answer: "A fungus is a multicellular organism that includes mushrooms, yeasts and molds." },
    { pattern: /what.?is.?a.?protozoan|protozoan/i, answer: "A protozoan is a single-celled eukaryotic organism." },

    // ===== EARTH & GEOGRAPHY =====
    // Comprehensive countries and capitals
    { pattern: /capital.?of.?afghanistan/i, answer: "Kabul" },
    { pattern: /capital.?of.?albania/i, answer: "Tirana" },
    { pattern: /capital.?of.?algeria/i, answer: "Algiers" },
    { pattern: /capital.?of.?andorra/i, answer: "Andorra la Vella" },
    { pattern: /capital.?of.?angola/i, answer: "Luanda" },
    { pattern: /capital.?of.?antigua.?and.?barbuda/i, answer: "St. John's" },
    { pattern: /capital.?of.?argentina/i, answer: "Buenos Aires" },
    { pattern: /capital.?of.?armenia/i, answer: "Yerevan" },
    { pattern: /capital.?of.?australia/i, answer: "Canberra" },
    { pattern: /capital.?of.?austria/i, answer: "Vienna" },
    { pattern: /capital.?of.?azerbaijan/i, answer: "Baku" },
    { pattern: /capital.?of.?bahamas/i, answer: "Nassau" },
    { pattern: /capital.?of.?bahrain/i, answer: "Manama" },
    { pattern: /capital.?of.?bangladesh/i, answer: "Dhaka" },
    { pattern: /capital.?of.?barbados/i, answer: "Bridgetown" },
    { pattern: /capital.?of.?belarus/i, answer: "Minsk" },
    { pattern: /capital.?of.?belgium/i, answer: "Brussels" },
    { pattern: /capital.?of.?belize/i, answer: "Belmopan" },
    { pattern: /capital.?of.?benin/i, answer: "Porto-Novo" },
    { pattern: /capital.?of.?bhutan/i, answer: "Thimphu" },
    { pattern: /capital.?of.?bolivia/i, answer: "Sucre" },
    { pattern: /capital.?of.?bosnia.?herzegovina/i, answer: "Sarajevo" },
    { pattern: /capital.?of.?botswana/i, answer: "Gaborone" },
    { pattern: /capital.?of.?brazil/i, answer: "Brasília" },
    { pattern: /capital.?of.?brunei/i, answer: "Bandar Seri Begawan" },
    { pattern: /capital.?of.?bulgaria/i, answer: "Sofia" },
    { pattern: /capital.?of.?burkina.?faso/i, answer: "Ouagadougou" },
    { pattern: /capital.?of.?burundi/i, answer: "Gitega" },
    { pattern: /capital.?of.?cape.?verde/i, answer: "Praia" },
    { pattern: /capital.?of.?cambodia/i, answer: "Phnom Penh" },
    { pattern: /capital.?of.?cameroon/i, answer: "Yaoundé" },
    { pattern: /capital.?of.?canada/i, answer: "Ottawa" },
    { pattern: /capital.?of.?central.?african.?republic/i, answer: "Bangui" },
    { pattern: /capital.?of.?chad/i, answer: "N'Djamena" },
    { pattern: /capital.?of.?chile/i, answer: "Santiago" },
    { pattern: /capital.?of.?china/i, answer: "Beijing" },
    { pattern: /capital.?of.?colombia/i, answer: "Bogotá" },
    { pattern: /capital.?of.?comoros/i, answer: "Moroni" },
    { pattern: /capital.?of.?congo.?democratic.?republic/i, answer: "Kinshasa" },
    { pattern: /capital.?of.?costa.?rica/i, answer: "San José" },
    { pattern: /capital.?of.?côte.?d'ivoire/i, answer: "Yamoussoukro" },
    { pattern: /capital.?of.?croatia/i, answer: "Zagreb" },
    { pattern: /capital.?of.?cuba/i, answer: "Havana" },
    { pattern: /capital.?of.?cyprus/i, answer: "Nicosia" },
    { pattern: /capital.?of.?czech.?republic/i, answer: "Prague" },
    { pattern: /capital.?of.?denmark/i, answer: "Copenhagen" },
    { pattern: /capital.?of.?djibouti/i, answer: "Djibouti City" },
    { pattern: /capital.?of.?dominica/i, answer: "Roseau" },
    { pattern: /capital.?of.?ecuador/i, answer: "Quito" },
    { pattern: /capital.?of.?egypt/i, answer: "Cairo" },
    { pattern: /capital.?of.?el.?salvador/i, answer: "San Salvador" },
    { pattern: /capital.?of.?equatorial.?guinea/i, answer: "Malabo" },
    { pattern: /capital.?of.?eritrea/i, answer: "Asmara" },
    { pattern: /capital.?of.?estonia/i, answer: "Tallinn" },
    { pattern: /capital.?of.?eswatini/i, answer: "Lobamba" },
    { pattern: /capital.?of.?ethiopia/i, answer: "Addis Ababa" },
    { pattern: /capital.?of.?fiji/i, answer: "Suva" },
    { pattern: /capital.?of.?finland/i, answer: "Helsinki" },
    { pattern: /capital.?of.?france/i, answer: "Paris" },
    { pattern: /capital.?of.?gabon/i, answer: "Libreville" },
    { pattern: /capital.?of.?gambia/i, answer: "Banjul" },
    { pattern: /capital.?of.?georgia/i, answer: "Tbilisi" },
    { pattern: /capital.?of.?germany/i, answer: "Berlin" },
    { pattern: /capital.?of.?ghana/i, answer: "Accra" },
    { pattern: /capital.?of.?greece/i, answer: "Athens" },
    { pattern: /capital.?of.?guatemala/i, answer: "Guatemala City" },
    { pattern: /capital.?of.?guinea/i, answer: "Conakry" },
    { pattern: /capital.?of.?guinea-bissau/i, answer: "Bissau" },
    { pattern: /capital.?of.?guyana/i, answer: "Georgetown" },
    { pattern: /capital.?of.?haiti/i, answer: "Port-au-Prince" },
    { pattern: /capital.?of.?honduras/i, answer: "Tegucigalpa" },
    { pattern: /capital.?of.?hungary/i, answer: "Budapest" },
    { pattern: /capital.?of.?iceland/i, answer: "Reykjavík" },
    { pattern: /capital.?of.?india/i, answer: "New Delhi" },
    { pattern: /capital.?of.?indonesia/i, answer: "Jakarta" },
    { pattern: /capital.?of.?iran/i, answer: "Tehran" },
    { pattern: /capital.?of.?iraq/i, answer: "Baghdad" },
    { pattern: /capital.?of.?ireland/i, answer: "Dublin" },
    { pattern: /capital.?of.?israel/i, answer: "Jerusalem" },
    { pattern: /capital.?of.?italy/i, answer: "Rome" },
    { pattern: /capital.?of.?jamaica/i, answer: "Kingston" },
    { pattern: /capital.?of.?japan/i, answer: "Tokyo" },
    { pattern: /capital.?of.?jordan/i, answer: "Amman" },
    { pattern: /capital.?of.?kazakhstan/i, answer: "Astana" },
    { pattern: /capital.?of.?kenya/i, answer: "Nairobi" },
    { pattern: /capital.?of.?kiribati/i, answer: "South Tarawa" },
    { pattern: /capital.?of.?kuwait/i, answer: "Kuwait City" },
    { pattern: /capital.?of.?kyrgyzstan/i, answer: "Bishkek" },
    { pattern: /capital.?of.?laos/i, answer: "Vientiane" },
    { pattern: /capital.?of.?latvia/i, answer: "Riga" },
    { pattern: /capital.?of.?lebanon/i, answer: "Beirut" },
    { pattern: /capital.?of.?lesotho/i, answer: "Maseru" },
    { pattern: /capital.?of.?liberia/i, answer: "Monrovia" },
    { pattern: /capital.?of.?libya/i, answer: "Tripoli" },
    { pattern: /capital.?of.?liechtenstein/i, answer: "Vaduz" },
    { pattern: /capital.?of.?lithuania/i, answer: "Vilnius" },
    { pattern: /capital.?of.?luxembourg/i, answer: "Luxembourg City" },
    { pattern: /capital.?of.?madagascar/i, answer: "Antananarivo" },
    { pattern: /capital.?of.?malawi/i, answer: "Lilongwe" },
    { pattern: /capital.?of.?malaysia/i, answer: "Kuala Lumpur" },
    { pattern: /capital.?of.?maldives/i, answer: "Malé" },
    { pattern: /capital.?of.?mali/i, answer: "Bamako" },
    { pattern: /capital.?of.?malta/i, answer: "Valletta" },
    { pattern: /capital.?of.?marshall.?islands/i, answer: "Majuro" },
    { pattern: /capital.?of.?mauritania/i, answer: "Nouakchott" },
    { pattern: /capital.?of.?mauritius/i, answer: "Port Louis" },
    { pattern: /capital.?of.?mexico/i, answer: "Mexico City" },
    { pattern: /capital.?of.?micronesia/i, answer: "Palikir" },
    { pattern: /capital.?of.?moldova/i, answer: "Chișinău" },
    { pattern: /capital.?of.?monaco/i, answer: "Monaco" },
    { pattern: /capital.?of.?mongolia/i, answer: "Ulaanbaatar" },
    { pattern: /capital.?of.?montenegro/i, answer: "Podgorica" },
    { pattern: /capital.?of.?morocco/i, answer: "Rabat" },
    { pattern: /capital.?of.?mozambique/i, answer: "Maputo" },
    { pattern: /capital.?of.?myanmar/i, answer: "Naypyidaw" },
    { pattern: /capital.?of.?namibia/i, answer: "Windhoek" },
    { pattern: /capital.?of.?nauru/i, answer: "Yaren" },
    { pattern: /capital.?of.?nepal/i, answer: "Kathmandu" },
    { pattern: /capital.?of.?netherlands/i, answer: "Amsterdam" },
    { pattern: /capital.?of.?new.?zealand/i, answer: "Wellington" },
    { pattern: /capital.?of.?nicaragua/i, answer: "Managua" },
    { pattern: /capital.?of.?niger/i, answer: "Niamey" },
    { pattern: /capital.?of.?nigeria/i, answer: "Abuja" },
    { pattern: /capital.?of.?norway/i, answer: "Oslo" },
    { pattern: /capital.?of.?oman/i, answer: "Muscat" },
    { pattern: /capital.?of.?pakistan/i, answer: "Islamabad" },
    { pattern: /capital.?of.?palau/i, answer: "Ngerulmud" },
    { pattern: /capital.?of.?panama/i, answer: "Panama City" },
    { pattern: /capital.?of.?papua.?new.?guinea/i, answer: "Port Moresby" },
    { pattern: /capital.?of.?paraguay/i, answer: "Asunción" },
    { pattern: /capital.?of.?peru/i, answer: "Lima" },
    { pattern: /capital.?of.?philippines/i, answer: "Manila" },
    { pattern: /capital.?of.?poland/i, answer: "Warsaw" },
    { pattern: /capital.?of.?portugal/i, answer: "Lisbon" },
    { pattern: /capital.?of.?qatar/i, answer: "Doha" },
    { pattern: /capital.?of.?romania/i, answer: "Bucharest" },
    { pattern: /capital.?of.?russia/i, answer: "Moscow" },
    { pattern: /capital.?of.?rwanda/i, answer: "Kigali" },
    { pattern: /capital.?of.?saint.?kitts.?and.?nevis/i, answer: "Basseterre" },
    { pattern: /capital.?of.?saint.?lucia/i, answer: "Castries" },
    { pattern: /capital.?of.?saint.?vincent.?and.?the.?grenadines/i, answer: "Kingstown" },
    { pattern: /capital.?of.?samoa/i, answer: "Apia" },
    { pattern: /capital.?of.?san.?marino/i, answer: "San Marino" },
    { pattern: /capital.?of.?são.? Tome.?and.?Principe/i, answer: "São Tomé" },
    { pattern: /capital.?of.?saudi.?arabia/i, answer: "Riyadh" },
    { pattern: /capital.?of.?senegal/i, answer: "Dakar" },
    { pattern: /capital.?of.?serbia/i, answer: "Belgrade" },
    { pattern: /capital.?of.?seychelles/i, answer: "Victoria" },
    { pattern: /capital.?of.?sierra.?leone/i, answer: "Freetown" },
    { pattern: /capital.?of.?singapore/i, answer: "Singapore" },
    { pattern: /capital.?of.?slovakia/i, answer: "Bratislava" },
    { pattern: /capital.?of.?slovenia/i, answer: "Ljubljana" },
    { pattern: /capital.?of.?solomon.?islands/i, answer: "Honiara" },
    { pattern: /capital.?of.?somalia/i, answer: "Mogadishu" },
    { pattern: /capital.?of.?south.?africa/i, answer: "Pretoria" },
    { pattern: /capital.?of.?south.?sudan/i, answer: "Juba" },
    { pattern: /capital.?of.?spain/i, answer: "Madrid" },
    { pattern: /capital.?of.?sri.?lanka/i, answer: "Sri Jayawardenepura Kotte" },
    { pattern: /capital.?of.?sudan/i, answer: "Khartoum" },
    { pattern: /capital.?of.?sweden/i, answer: "Stockholm" },
    { pattern: /capital.?of.?switzerland/i, answer: "Bern" },
    { pattern: /capital.?of.?syria/i, answer: "Damascus" },
    { pattern: /capital.?of.?taiwan/i, answer: "Taipei" },
    { pattern: /capital.?of.?tajikistan/i, answer: "Dushanbe" },
    { pattern: /capital.?of.?tanzania/i, answer: "Dodoma" },
    { pattern: /capital.?of.?thailand/i, answer: "Bangkok" },
    { pattern: /capital.?of.?timor-leste/i, answer: "Dili" },
    { pattern: /capital.?of.?togo/i, answer: "Lomé" },
    { pattern: /capital.?of.?tonga/i, answer: "Nuku'alofa" },
    { pattern: /capital.?of.?trinidad.?and.?tobago/i, answer: "Port of Spain" },
    { pattern: /capital.?of.?tunisia/i, answer: "Tunis" },
    { pattern: /capital.?of.?turkey/i, answer: "Ankara" },
    { pattern: /capital.?of.?turkmenistan/i, answer: "Ashgabat" },
    { pattern: /capital.?of.?tuvalu/i, answer: "Funafuti" },
    { pattern: /capital.?of.?uganda/i, answer: "Kampala" },
    { pattern: /capital.?of.?ukraine/i, answer: "Kyiv" },
    { pattern: /capital.?of.?united.?arab.?emirates/i, answer: "Abu Dhabi" },
    { pattern: /capital.?of.?united.?kingdom/i, answer: "London" },
    { pattern: /capital.?of.?united.?states/i, answer: "Washington, D.C." },
    { pattern: /capital.?of.?uruguay/i, answer: "Montevideo" },
    { pattern: /capital.?of.?uzbekistan/i, answer: "Tashkent" },
    { pattern: /capital.?of.?vanuatu/i, answer: "Port Vila" },
    { pattern: /capital.?of.?vatican.?city/i, answer: "Vatican City" },
    { pattern: /capital.?of.?venezuela/i, answer: "Caracas" },
    { pattern: /capital.?of.?vietnam/i, answer: "Hanoi" },
    { pattern: /capital.?of.?yemen/i, answer: "Sana'a" },
    { pattern: /capital.?of.?zambia/i, answer: "Lusaka" },
    { pattern: /capital.?of.?zimbabwe/i, answer: "Harare" },

    // Continents and Oceans
    { pattern: /largest.?country/i, answer: "Russia is the largest country in the world by land area." },
    { pattern: /smallest.?country/i, answer: "Vatican City is the smallest independent country by area." },
    { pattern: /largest.?ocean/i, answer: "The Pacific Ocean is the largest ocean on Earth." },
    { pattern: /deepest.?ocean/i, answer: "The Mariana Trench is the deepest part of the world's oceans." },
    { pattern: /highest.?mountain/i, answer: "Mount Everest is the highest mountain above sea level, at approximately 8,849 metres." },
    { pattern: /how.?many.?continents/i, answer: "There are seven commonly recognized continents." },
    { pattern: /name.?of.?continents/i, answer: "The seven continents are Africa, Antarctica, Asia, Australia, Europe, North America, and South America." },
    { pattern: /name.?of.?oceans/i, answer: "The five oceans are Pacific, Atlantic, Indian, Southern (Antarctic), and Arctic." },

    // Animals
    { pattern: /what.?is.?a.?dog/i, answer: "A dog is a domesticated carnivorous mammal that is widely kept as a pet and working animal." },
    { pattern: /what.?is.?a.?cat/i, answer: "A cat is a small domesticated carnivorous mammal that is often kept as a pet." },
    { pattern: /what.?is.?a.?lion/i, answer: "A lion is a large carnivorous mammal of the cat family, living in prides in savannas." },
    { pattern: /what.?is.?a.?tiger/i, answer: "A tiger is the largest species of the cat family, known for its distinctive stripes." },
    { pattern: /what.?is.?an.?elephant/i, answer: "An elephant is the largest land animal, known for its trunk, tusks, and large ears." },
    { pattern: /what.?is.?a.?giraffe/i, answer: "A giraffe is the tallest living land animal, known for its long neck and spotted coat." },
    { pattern: /what.?is.?a.?zebra/i, answer: "A zebra is a species of wild horse native to Africa, recognized by its distinctive black-and-white stripes." },
    { pattern: /what.?is.?a.?bear/i, answer: "A bear is a large mammal with shaggy hair, short tails, and plantigrade paws." },
    { pattern: /what.?is.?a.?wolf/i, answer: "A wolf is a wild carnivorous mammal that lives and hunts in packs." },
    { pattern: /what.?is.?a.?eagle/i, answer: "An eagle is a large bird of prey with a powerful beak and keen eyesight." },
    { pattern: /what.?is.?a.?shark/i, answer: "A shark is a fish with a cartilaginous skeleton and a series of gill slits on the sides of its head." },
    { pattern: /what.?is.?a.?whale/i, answer: "A whale is a large marine mammal that breathes air through blowholes." },
    { pattern: /what.?is.?a.?giraffe/i, answer: "A giraffe is the tallest living land animal, known for its long neck and spotted coat." },
    { pattern: /what.?is.?a.?fox/i, answer: "A fox is a small omnivorous mammal that belongs to the dog family." },
    { pattern: /what.?is.?a.?rabbit/i, answer: "A rabbit is a small herbivorous mammal with long ears and powerful hind legs." },
    { pattern: /what.?is.?a.?horse/i, answer: "A horse is a large domesticated mammal used for riding and draft work." },
    { pattern: /what.?is.?a.?cow/i, answer: "A cow is a female bovine that is raised for its milk and meat." },
    { pattern: /what.?is.?a.?sheep/i, answer: "A sheep is a domesticated ruminant animal kept for its wool and meat." },
    { pattern: /what.?is.?a.?goat/i, answer: "A goat is a hollow-horned ruminant animal kept for its milk and meat." },

    // Famous People
    { pattern: /who.?is.?albert.?einstein/i, answer: "Albert Einstein was a theoretical physicist famous for developing the theory of relativity." },
    { pattern: /who.?isaac.?newton/i, answer: "Isaac Newton was a physicist and mathematician known for his laws of motion and universal gravitation." },
    { pattern: /who.?was.|leonardo.?da.?vinci/i, answer: "Leonardo da Vinci was an Italian Renaissance artist, inventor and scientist." },
    { pattern: /who.?was.|nikola.?tesla/i, answer: "Nikola Tesla was an inventor and electrical engineer known for his contributions to alternating-current technology." },
    { pattern: /who.?was.|marie.?curie/i, answer: "Marie Curie was a physicist and chemist renowned for her research on radioactivity." },
    { pattern: /who.?was.|winston.?churchill/i, answer: "Winston Churchill was a British statesman who led the United Kingdom during World War II." },
    { pattern: /who.?was.|nelson.?mandela/i, answer: "Nelson Mandela was a South African anti-apartheid revolutionary and political leader." },
    { pattern: /who.?was.|abu.?bakr.?al.?sadiq/i, answer: "Abu Bakr al-Siddiq was the first caliph of the Rashidun Caliphate." },
    { pattern: /who.?was.|prophet.|muhammad/i, answer: "Prophet Muhammad was the founder of Islam." },
    { pattern: /who.?was.|genghis.|khan/i, answer: "Genghis Khan was the founder and first Great Khan of the Mongol Empire." },
    { pattern: /who.?was.|napoleon/i, answer: "Napoleon Bonaparte was a French military and political leader who rose to prominence during the French Revolution." },
    { pattern: /who.?was.|abraham.?lincoln/i, answer: "Abraham Lincoln was the 16th President of the United States, who abolished slavery." },
    { pattern: /who.?was.|martin.?luther.?king.jr/i, answer: "Martin Luther King Jr. was an American Baptist minister and activist." },

    // Currencies
    { pattern: /what.?is.?the.?currency.?of.?usa/i, answer: "The currency of the United States is the US Dollar (USD)." },
    { pattern: /what.?is.?the.?currency.?of.?uk/i, answer: "The currency of the United Kingdom is the British Pound (GBP)." },
    { pattern: /what.?is.?the.?currency.?of.?europe/i, answer: "The currency of the European Union is the Euro (EUR)." },
    { pattern: /what.?is.?the.?currency.?of.?japan/i, answer: "The currency of Japan is the Yen (JPY)." },
    { pattern: /what.?is.?the.?currency.?of.?china/i, answer: "The currency of China is the Renminbi (RMB/CNY)." },
    { pattern: /what.?is.?the.?currency.?of.?india/i, answer: "The currency of India is the Indian Rupee (INR)." },
    { pattern: /what.?is.?the.?currency.?of.?australia/i, answer: "The currency of Australia is the Australian Dollar (AUD)." },
    { pattern: /what.?is.?the.?currency.?of.?canada/i, answer: "The currency of Canada is the Canadian Dollar (CAD)." },
    { pattern: /what.?is.?the.?currency.?of.?brazil/i, answer: "The currency of Brazil is the Brazilian Real (BRL)." },
    { pattern: /what.?is.?the.?currency.?of.?mexico/i, answer: "The currency of Mexico is the Mexican Peso (MXN)." },
    { pattern: /what.?is.?the.?currency.?of.?russia/i, answer: "The currency of Russia is the Russian Ruble (RUB)." },

    // Languages
    { pattern: /what.?language.?is.?spoken.?in.?usa/i, answer: "The most widely spoken language in the United States is English." },
    { pattern: /what.?language.?is.?spoken.?in.?uk/i, answer: "The most widely spoken language in the United Kingdom is English." },
    { pattern: /what.?language.?is.?spoken.?in.?china/i, answer: "The most widely spoken language in China is Mandarin Chinese." },
    { pattern: /what.?language.?is.?spoken.?in.?india/i, answer: "The most widely spoken language in India is Hindi." },
    { pattern: /what.?language.?is.?spoken.?in.?france/i, answer: "The most widely spoken language in France is French." },
    { pattern: /what.?language.?is.?spoken.?in.?spain/i, answer: "The most widely spoken language in Spain is Spanish." },
    { pattern: /what.?language.?is.?spoken.?in.?germany/i, answer: "The most widely spoken language in Germany is German." },
    { pattern: /what.?language.?is.?spoken.?in.?italy/i, answer: "The most widely spoken language in Italy is Italian." },
    { pattern: /what.?language.?is.?spoken.?in.?portugal/i, answer: "The most widely spoken language in Portugal is Portuguese." },

    // Solar System
    { pattern: /what.?is.?the.?largest.?planet/i, answer: " Jupiter is the largest planet in the Solar System." },
    { pattern: /what.?is.?the.?hot.?planet/i, answer: "Venus is the hottest planet in the Solar System." },
    { pattern: /what.?is.?the.?red.?planet/i, answer: "Mars is known as the Red Planet." },
    { pattern: /what.?is.?the.?third.?planet.from.the.sun/i, answer: "Earth is the third planet from the Sun." },
    { pattern: /how.?many.?planets.?are.?in.the.solar.system/i, answer: "There are eight planets in the Solar System." },
    { pattern: /what.?is.?a.?comet/i, answer: "A comet is an icy small Solar System body that displays a visible atmosphere or coma when passing close to the Sun." },
    { pattern: /what.?is.?a.?meteor/i, answer: "A meteor is the streak of light seen when a meteoroid enters Earth's atmosphere and burns up." },
    { pattern: /what.?is.?a.?asteroid/i, answer: "An asteroid is a small rocky or metallic object orbiting the Sun." },

    // Books
    { pattern: /who.?wrote.?harry.?potter/i, answer: "J.K. Rowling wrote the Harry Potter series." },
    { pattern: /who.?wrote.?the.?great.?gatsby/i, answer: "F. Scott Fitzgerald wrote The Great Gatsby." },
    { pattern: /who.?wrote.?1984/i, answer: "George Orwell wrote the novel 1984." },
    { pattern: /who.?wrote.?to.?kill.?a.?mockingbird/i, answer: "Harper Lee wrote To Kill a Mockingbird." },

    // Movies
    { pattern: /who.?directed.?the.?godfather/i, answer: "Francis Ford Coppola directed The Godfather." },
    { pattern: /who.?starred.?in.?the.?matrix/i, answer: "Keanu Reeves starred in The Matrix." },
    { pattern: /what.?is.?the.?highest.?grossing.?movie/i, answer: "Avatar is the highest-grossing movie of all time." },

    // Technology
    { pattern: /what.?is.?a.?smartphone/i, answer: "A smartphone is a mobile device that combines telephone functionality with computing capabilities." },
    { pattern: /what.?is.?a.?tablet/i, answer: "A tablet is a portable computer with a mobile operating system and touchscreen display." },
    { pattern: /what.?is.?a.?laptop/i, answer: "A laptop is a portable personal computer with a clamshell form factor." },
    { pattern: /what.?is.?wifi/i, answer: "Wi-Fi is a wireless networking technology that connects devices to a local network." },
    { pattern: /what.?is.?bluetooth/i, answer: "Bluetooth is a wireless technology standard for exchanging data over short distances." },

    // Food
    { pattern: /what.?is.?pizza/i, answer: "Pizza is a savory dish of Italian origin consisting of a usually round, flattened base of leavened wheat-topped with tomatoes cheese and various other toppings." },
    { pattern: /what.?is.?sushi/i, answer: "Sushi is a Japanese dish of specially prepared vinegared rice topped with various ingredients such as seafood and vegetables." },
    { pattern: /what.?is.?taco/i, answer: "A taco is a traditional Mexican dish of a corn or wheat tortilla folded or rolled around a filling." },

    // History
    { pattern: /when.?did.?world.|war.?2.?end/i, answer: "World War II ended in 1945." },
    { pattern: /when.?did.?world.|war.?1.?start/i, answer: "World War I began in 1914." },
    { pattern: /when.?did.?the.?titanic.|sink/i, answer: "The RMS Titanic sank on April 15, 1912." },
    { pattern: /when.?was.?the.? declaration.?of.?independence.?signed/i, answer: "The United States Declaration of Independence was signed on July 4, 1776." },

    // Science - Physics
    { pattern: /what.?is.|e=mc.?2/i, answer: "E=mc² is Einstein's mass-energy equivalence formula, showing that mass and energy are interchangeable." },
    { pattern: /newton|force|mass|acceleration/i, answer: "Force equals mass times acceleration (F = ma), one of Newton's laws of motion." },

    // Science - Chemistry
    { pattern: /what.?is.|water/i, answer: "Water is a transparent, tasteless, odorless chemical substance that is the main constituent of Earth's hydrosphere." },
    { pattern: /what.?is.|co2|carbon.?dioxide/i, answer: "CO2 (Carbon Dioxide) is a colorless gas with the formula CO2, produced by burning carbon and by respiration." },

    // ===== FLEXIBLE PATTERN MATCHING =====
    // These entries normalize input for flexible matching
    { pattern: /what.?is.?your.?name|your.?name.?is|name.?what/i, answer: "I'm NepeX, your personal AI assistant!" },
    { pattern: /what.?is.?pi|pi.?is|3.?14.?15/i, answer: "Pi (π) is a mathematical constant approximately equal to 3.14159265." },
    { pattern: /how.?many.?bones|bones.?count|206.?bones/i, answer: "A typical adult human skeleton has 206 bones." },

    // ===== FALLBACK MUST BE LAST =====
    { pattern: /.*/, answer: "I don't know that yet. Teach me something new!" }
];

// SMART UTILITIES
// Get current date/time for dynamic responses
function getCurrentDate() {
    const now = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    return now.toLocaleDateString(undefined, options);
}

// Get current time
function getCurrentTime() {
    const now = new Date();
    return now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

// NORMALIZE USER INPUT
// - Converts to lowercase
// - Removes extra spaces
// - Handles mixed case and special formatting
// - Handles "w h a t 1 s y r na e" style input (spaces between letters)
// - Handles complex spacing patterns and Unicode normalization
function normalizeInput(question) {
    // Convert to lowercase
    let normalized = question.toLowerCase().trim();

    // Remove extra spaces between words
    normalized = normalized.replace(/\s+/g, ' ');

    // For "spaced letters" format like "W hAt 1s y.r na e"
    // Remove ALL spaces to create a no-spaces version
    const nospaces = normalized.replace(/\s/g, '');

    // Strip common filler words/phrases for better matching
    const fillers = ['what', 'is', 'the', 'a', 'an', 'you', 'i', 'we', 'they', 'it', 'this', 'that', 'and', 'or', 'but'];
    const words = normalized.split(' ');
    const filteredWords = words.filter(word => !fillers.includes(word));
    const filteredNormalized = filteredWords.join(' ');

    // Enhanced normalization for better pattern matching
    const enhancedNormalized = filteredNormalized
        .replace(/[^a-z0-9]/g, '')  // Remove non-alphanumeric chars
        .replace(/([a-z])([A-Z])/g, '$1 $2')  // Split camelCase
        .replace(/\s+/g, ' ')  // Normalize spaces
        .trim();

    return {
        lowercase: enhancedNormalized,
        nospaces: nospaces,
        original: question,
        enhanced: normalized
    };
}

// LEARNING MECHANISM - Try to match learned facts
function tryLearnedFacts(normalized) {
    for (const fact of learnedFacts) {
        if (fact.pattern.test(normalized.lowercase) || fact.pattern.test(normalized.nospaces) || fact.pattern.test(normalized.enhanced)) {
            return fact.answer;
        }
    }
    return null;
}

// ===== EXPERIENCE & CONTEXT MEMORY =====
// Stores conversation context, user preferences, and interaction history
// for more personalized and context-aware responses
const experienceMemory = {
    context: [],           // recent conversation turns for context
    preferences: {},       // user-stated preferences (name, likes, etc.)
    conversationCount: 0,  // total turns in this session
    topicsDiscussed: []    // topics we've talked about
};

// Add a turn to experience memory (called after each exchange)
function rememberTurn(userText, aiText) {
    experienceMemory.context.push({ user: userText, ai: aiText, time: Date.now() });
    if (experienceMemory.context.length > 12) {
        experienceMemory.context.shift();
    }
    experienceMemory.conversationCount++;

    // Extract topics mentioned
    const topicMatch = userText.match(/(?:about|on|regarding)\s+([a-z0-9 ]+)/i);
    if (topicMatch && !experienceMemory.topicsDiscussed.includes(topicMatch[1].trim().toLowerCase())) {
        experienceMemory.topicsDiscussed.push(topicMatch[1].trim().toLowerCase());
    }
}

// Detect user-stated preferences from their message
// e.g. "my name is X", "I like Y", "call me Z"
function extractPreferences(text) {
    const lower = text.toLowerCase();

    const nameMatch = lower.match(/(?:my name is|call me|i am called|i'm called)\s+([a-z0-9 ]+)/i);
    if (nameMatch) {
        experienceMemory.preferences.name = nameMatch[1].trim();
    }

    const likeMatch = lower.match(/i (?:really )?(?:like|love|enjoy)\s+([a-z0-9 ]+)/i);
    if (likeMatch) {
        if (!experienceMemory.preferences.likes) experienceMemory.preferences.likes = [];
        if (!experienceMemory.preferences.likes.includes(likeMatch[1].trim())) {
            experienceMemory.preferences.likes.push(likeMatch[1].trim());
        }
    }

    const dislikeMatch = lower.match(/i (?:really )?(?:dislike|hate|can't stand)\s+([a-z0-9 ]+)/i);
    if (dislikeMatch) {
        if (!experienceMemory.preferences.dislikes) experienceMemory.preferences.dislikes = [];
        if (!experienceMemory.preferences.dislikes.includes(dislikeMatch[1].trim())) {
            experienceMemory.preferences.dislikes.push(dislikeMatch[1].trim());
        }
    }
}

// Build a context-aware prefix for responses when relevant
function getContextPrefix() {
    const prefs = experienceMemory.preferences;
    const parts = [];
    if (prefs.name) parts.push(`(I'll remember you're ${prefs.name}.)`);
    return parts.length ? parts.join(" ") + " " : "";
}

// ===== KNOWLEDGE GENERALIZATION =====
// When exact KB match fails, try fuzzy concept matching.
// Returns best partial match answer if confidence is high enough, else null.
const conceptKeywords = {
    "programming": ["code", "coding", "program", "develop", "software", "debug"],
    "web": ["website", "html", "css", "javascript", "browser", "url", "http", "domain", "hosting"],
    "science": ["physics", "chemistry", "biology", "atom", "molecule", "energy", "force", "gravity", "cell"],
    "space": ["planet", "star", "galaxy", "universe", "sun", "moon", "mars", "earth", "comet", "asteroid"],
    "geography": ["country", "capital", "continent", "ocean", "mountain", "river", "city"],
    "history": ["war", "ancient", "empire", "king", "queen", "president", "revolution", "century"],
    "technology": ["computer", "software", "hardware", "internet", "ai", "robot", "phone", "laptop"],
    "math": ["number", "calculate", "equation", "algebra", "geometry", "pi", "sum", "plus", "minus", "times"],
    "biology": ["animal", "plant", "human", "body", "organ", "dna", "blood", "bone", "bacteria", "virus"]
};

function fuzzyConceptMatch(question) {
    const lower = question.toLowerCase();
    let bestTopic = null;
    let bestScore = 0;

    for (const [topic, keywords] of Object.entries(conceptKeywords)) {
        let score = 0;
        for (const kw of keywords) {
            if (lower.includes(kw)) score++;
        }
        if (score > bestScore) {
            bestScore = score;
            bestTopic = topic;
        }
    }

    if (bestTopic && bestScore >= 1) {
        const topicAnswers = {
            "programming": "That sounds like a programming/software topic! I can help with HTML, CSS, JavaScript, Python, Java, and more. What specifically would you like to know?",
            "web": "That's related to web technology! I know about HTML, CSS, JavaScript, URLs, hosting, and browsers. What would you like to explore?",
            "science": "Great science question! I can discuss physics, chemistry, and biology concepts. What specifically are you curious about?",
            "space": "Space is fascinating! I know about planets, stars, galaxies, and the solar system. What would you like to know?",
            "geography": "Geography! I can tell you about countries, capitals, continents, and oceans. Which place are you interested in?",
            "history": "History is full of stories! I know about major wars, empires, and historical figures. What era or event interests you?",
            "technology": "Technology moves fast! I can talk about computers, the internet, AI, and gadgets. What aspect are you curious about?",
            "math": "Math! I can help with basic concepts, constants like pi, and simple calculations. What math topic do you need?",
            "biology": "Biology is amazing! I can discuss animals, the human body, cells, DNA, and more. What would you like to learn?"
        };
        return topicAnswers[bestTopic] || null;
    }
    return null;
}

// ===== SENTIMENT / EMOTION RECOGNITION =====
function detectSentiment(text) {
    const lower = text.toLowerCase();
    const positive = ["happy", "great", "awesome", "excited", "love", "good", "amazing", "wonderful", "fantastic", "excellent", "perfect", "glad"];
    const negative = ["sad", "bad", "terrible", "awful", "hate", "angry", "upset", "frustrated", "worried", "anxious", "lonely", "depressed", "stressed"];
    const question = ["how", "what", "why", "when", "where", "who", "which", "can you", "could you", "would you", "is it", "are there"];

    let pos = 0, neg = 0, isQ = false;
    for (const w of positive) if (lower.includes(w)) pos++;
    for (const w of negative) if (lower.includes(w)) neg++;
    for (const q of question) if (lower.includes(q)) isQ = true;

    if (pos > neg) return "positive";
    if (neg > pos) return "negative";
    if (isQ) return "question";
    return "neutral";
}

// ===== SIMPLE MATH EVALUATOR =====
// Safely evaluates basic arithmetic expressions found in text
function tryMath(text) {
    // Match patterns like "2 + 2", "what is 5 * 3", "calculate 10 / 2"
    const cleaned = text.toLowerCase().replace(/what is|what's|calculate|compute|solve|evaluate|equals?/g, "").trim();
    // Only allow digits, operators, parentheses, decimal points, spaces
    if (/^[\d\s+\-*/().%]+$/.test(cleaned) && /[+\-*/]/.test(cleaned)) {
        try {
            // Use Function to safely evaluate arithmetic (no arbitrary code)
            const result = Function(`"use strict"; return (${cleaned})`)();
            if (typeof result === "number" && isFinite(result)) {
                return `The answer is ${result}.`;
            }
        } catch (e) {
            return null;
        }
    }
    return null;
}

// ===== SMART ANSWER ENGINE =====
// Pipeline: learned facts -> KB -> fuzzy concept -> math -> teach-me -> sentiment-aware fallback
function getAnswer(question) {
    // Initialize learned facts if not already done
    initializeLearnedFacts();

    // Extract preferences from this message (for future context)
    extractPreferences(question);

    // Normalize the input for flexible matching
    const normalized = normalizeInput(question);

    // 1. Try learned facts first (user-taught knowledge takes priority)
    const learnedResult = tryLearnedFacts(normalized);
    if (learnedResult) {
        return learnedResult;
    }

    // 2. Check for "learn this" / "teach me" patterns (teaching is explicit)
    const lowerQuestion = question.toLowerCase().trim();
    if (/teach.?me|learn.?this|remember.?this/i.test(lowerQuestion)) {
        let toLearn = lowerQuestion;
        const teachMatches = lowerQuestion.match(/teach.?me(.*)/i);
        const learnMatches = lowerQuestion.match(/learn.?this(.*)/i);

        if (teachMatches && teachMatches[1]) {
            toLearn = teachMatches[1].trim();
        } else if (learnMatches && learnMatches[1]) {
            toLearn = learnMatches[1].trim();
        }

        if (toLearn) {
            const learnPattern = new RegExp(`.*${toLearn.split(' ').join('.*')}.*`, "i");
            learnedFacts.push({
                pattern: learnPattern,
                answer: `I've learned that! ${toLearn}. Is there anything else you'd like me to know?`
            });
            saveLearnedFacts();
            return `I've learned that! ${toLearn}. Is there anything else you'd like me to know?`;
        }
    }

    // 3. Try math evaluation (before KB so short keywords don't hijack expressions)
    const mathResult = tryMath(question);
    if (mathResult) {
        return mathResult;
    }

    // 4. Try knowledge base match (with normalized input) — skip the /.* fallback
    for (const entry of knowledgeBase) {
        if (entry.pattern.source === ".*") continue;
        if (entry.pattern.test(normalized.lowercase) || entry.pattern.test(normalized.nospaces) || entry.pattern.test(normalized.enhanced)) {
            // Personalize response if we know the user's name
            const prefix = getContextPrefix();
            return prefix + entry.answer;
        }
    }

    // 5. Fuzzy concept matching (knowledge generalization)
    const fuzzyResult = fuzzyConceptMatch(question);
    if (fuzzyResult) {
        return getContextPrefix() + fuzzyResult;
    }

    // 6. Sentiment-aware fallback
    const sentiment = detectSentiment(question);
    let fallback;
    switch (sentiment) {
        case "positive":
            fallback = "I'm glad you're feeling positive! I don't have a specific answer for that yet, but you can teach me by saying \"teach me ...\". What would you like to explore?";
            break;
        case "negative":
            fallback = "I'm sorry you're feeling that way. I'm here to help if you want to talk or learn something. You can also teach me new things by saying \"teach me ...\".";
            break;
        case "question":
            fallback = "That's an interesting question! I don't have that in my knowledge base yet. Try rephrasing, or teach me the answer by saying \"teach me ...\"!";
            break;
        default:
            fallback = "I don't know that yet. Teach me something new! (Try \"teach me ...\" or ask about programming, science, geography, and more.)";
    }
    return fallback;
}

// SEND MESSAGE
function sendMessage() {
    let question = input.value.trim();

    if (question === "") return;

    if (!activeChatId) {

        activeChatId = Date.now().toString();

        const newChatData = {
            id: activeChatId,
            title: question.slice(0, 28),
            messages: []
        };

        chats.push(newChatData);
    }

    let chat = getActiveChat();

    chat.messages.push({
        text: question,
        type: "user-message"
    });

    welcome.style.display = "none";

    addMessage(question, "user-message");

    input.value = "";

    // SHOW THINKING INDICATOR
    thinkingIndicator.style.display = "flex";
    chatbox.appendChild(thinkingIndicator);

    const answer = getAnswer(question);

    setTimeout(() => {

        // HIDE THINKING INDICATOR
        thinkingIndicator.style.display = "none";

        chat.messages.push({
            text: answer,
            type: "ai-message"
        });

        addMessage(answer, "ai-message");

        // Record this exchange in experience memory for context awareness
        rememberTurn(question, answer);

        saveChats();
        renderHistory();

    }, 1000);

    saveChats();
    renderHistory();
}

// SUGGESTIONS
function useSuggestion(question) {
    input.value = question;
    sendMessage();
}

// ENTER / CTRL+ENTER TO SEND
// Plain Enter sends the message. Shift+Enter inserts a newline (textarea default).
// Ctrl+Enter is also supported as an alternate send shortcut.
input.addEventListener("keydown", function(event) {

    // If using IME (like for Japanese/Chinese), Enter is used to confirm selection
    if (event.isComposing) return;

    if (event.key === "Enter" || event.keyCode === 13 || event.which === 13) {
        if (event.shiftKey) {
            // Shift+Enter: let the textarea insert a newline
            return;
        }
        // Plain Enter or Ctrl+Enter (since shift is false)
        event.preventDefault();
        sendMessage();
    }

});

// AUTO EXPAND INPUT
input.addEventListener("input", function() {

    input.style.height = "auto";
    input.style.height = input.scrollHeight + "px";

});

// LOAD PREVIOUS CHATS WHEN WEBSITE OPENS
renderHistory();

// Initialize learned facts on load
initializeLearnedFacts();

// ===== ENHANCED UI: GOLDEN FLASHING STARS IN INPUT BAR =====
// CSS for the input area glowing stars effect
const starStyle = document.createElement('style');
starStyle.textContent = `
    /* Star container - absolute position over the input */
    .star-container {
        position: relative;
        display: inline-block;
        width: 100%;
        height: 100%;
    }

    /* Individual star */
    .star {
        position: absolute;
        width: 12px;
        height: 12px;
        background: gold;
        clip-path: polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 72%, 21% 91%, 32% 57%, 2% 35%, 39% 35%);
        animation: float-glow 2s ease-in-out infinite;
        filter: drop-shadow(0 0 4px rgba(255, 215, 0, 0.8));
    }

    @keyframes float-glow {
        0%, 100% { transform: translateY(0) scale(1); opacity: 1; }
        50% { transform: translateY(-10px) scale(1.2); opacity: 0.8; }
    }

    /* Glowing background effect */
    .glow-bg {
        position: absolute;
        top: 0; left: 0; right: 0; bottom: 0;
        pointer-events: none;
        background: radial-gradient(circle at 30% 20%, rgba(255, 215, 0, 0.15) 0%, transparent 50%),
                        radial-gradient(circle at 70% 80%, rgba(255, 215, 0, 0.1) 0%, transparent 50%);
        animation: background-shine 3s ease-in-out infinite;
    }

    @keyframes background-shine {
        0%, 100% { opacity: 0.3; }
        50% { opacity: 0.6; }
    }

    /* Reduce motion for reduced-preference */
    @media (prefers-reduced-motion: reduce) {
        .star { animation: none; }
        .glow-bg { animation: none; opacity: 0.1; }
    }
`;

document.head.appendChild(starStyle);

// Apply star effect to the input container
const app = document.querySelector('.app');
if (app) {
    const inputBox = input.closest('div') || input.parentElement;
    if (inputBox) {
        const starContainer = document.createElement('div');
        starContainer.className = 'star-container';
        starContainer.style.cssText = `
            position: relative;
            width: 100%;
            padding-bottom: 100%; /* Maintain aspect ratio */
            pointer-events: none;
        `;

        // Insert before the input
        inputBox.style.position = 'relative';
        inputBox.style.display = 'inline-block';
        inputBox.style.width = '100%';

        // Clear button inside input
        const clearBtn = document.querySelector('.clear-btn');
        if (clearBtn) {
            clearBtn.style.position = 'absolute';
            clearBtn.style.right = '8px';
            clearBtn.style.top = '50%';
            clearBtn.style.transform = 'translateY(-50%)';
            clearBtn.style.zIndex = '100';
        }

        // Insert stars randomly around the input
        for (let i = 0; i < 8; i++) {
            const star = document.createElement('div');
            star.className = 'star';
            star.style.left = `${Math.random() * 100}%`;
            star.style.top = `${Math.random() * 100}%`;
            star.style.animationDelay = `${i * 0.2}s`;
            starContainer.appendChild(star);
        }

        // Insert glow bg
        const glowBg = document.createElement('div');
        glowBg.className = 'glow-bg';
        starContainer.appendChild(glowBg);

        // Insert before input in the chatbox or appropriate container
        const chatbox = document.getElementById('chatbox');
        if (chatbox && chatbox.contains(input)) {
            chatbox.style.position = 'relative';
            chatbox.style.zIndex = '1';
            input.parentNode.insertBefore(starContainer, input);
        }
    }
}

// ===== AUTH INITIALIZATION =====
if (typeof initAuthListener === "function") {
    initAuthListener();
}