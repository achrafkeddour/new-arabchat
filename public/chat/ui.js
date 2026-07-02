// ui.js
window.currentRecipient = null;
window.darkMode = localStorage.getItem('darkMode') === 'true' || false;
window.currentUsername = null; // Initialize as null
window.currentProfileUser = null; // Initialize as null

// --- New shared state (used by messages.js / users.js too) ---
window.lastRenderedDate = null;     // tracks date separators for the open conversation
window.unreadCounts = {};           // { username: count } of unread messages
window.lastSeenMap = JSON.parse(localStorage.getItem('lastSeenMap') || '{}'); // { username: timestamp }
window.onlineUsersList = [];        // most recent online-users array from the server
window.pendingNewMessages = 0;      // messages received while scrolled up, not yet seen

// Debug logs for lifecycle events
$(document).ready(function() {
  console.log('Document ready, checking for automatic triggers'); // Debug log
});

window.socket.on('connect', function() {
  console.log('Socket connected, checking for automatic profile triggers'); // Debug log
});

// Receive the username from the server
window.socket.on('set username', function(username) {
  console.log('Received username from server:', username); // Debug log
  window.currentUsername = username;
  // Do NOT call showOwnProfile() here
});

function showUserList() {
  console.log('Showing user list'); // Debug log
  $("#conversationView").removeClass("active");
  $("#userList").addClass("active");
  $("#userSearch").val("");
}

showUserList();

function showConversation(recipient) {
  console.log('Showing conversation with:', recipient); // Debug log
  window.currentRecipient = recipient;
  window.lastRenderedDate = null; // reset date separators for the new conversation
  clearUnread(recipient);
  $("#userList").removeClass("active");
  $("#conversationView").addClass("active");
  $("#conversationTitle").text(`Chatting with ${recipient}`);
  $("#messages").empty();
  $("#typingIndicator").text("");
  hideScrollToBottomBtn();
  updateConversationPresence();
  window.socket.emit("get messages", { withUser: recipient });
}

function toggleDarkMode() {
  window.darkMode = !window.darkMode;
  document.body.dataset.theme = window.darkMode ? 'dark' : 'light';
  localStorage.setItem('darkMode', window.darkMode);
  $("#themeToggle i").toggleClass("fa-moon fa-sun");
  console.log(`Theme switched to ${window.darkMode ? 'dark' : 'light'}`);
}

// --- Scrolling helpers ---

// True when the user is close enough to the bottom that we can safely
// auto-scroll without yanking them away from something they're reading.
function isNearBottom(threshold) {
  const el = document.getElementById("messages");
  if (!el) return true;
  threshold = threshold || 120;
  return el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
}

// Scrolls to the latest message. Pass force=true for actions that should
// always jump to the bottom (sending your own message, opening a
// conversation, clicking the "scroll to bottom" button).
function scrollMessages(force) {
  const messagesDiv = $("#messages");
  if (force || isNearBottom()) {
    messagesDiv.stop().animate({ scrollTop: messagesDiv.prop("scrollHeight") }, 300);
    hideScrollToBottomBtn();
  }
}

function showScrollToBottomBtn() {
  $("#scrollToBottomBtn").removeClass("d-none");
}

function hideScrollToBottomBtn() {
  $("#scrollToBottomBtn").addClass("d-none");
  $("#scrollToBottomBadge").addClass("d-none").text("0");
  window.pendingNewMessages = 0;
}

// --- Date separators ---

function formatDateLabel(dateObj) {
  const now = new Date();
  const msgDay = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today - msgDay) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return dateObj.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

// Inserts a "Today" / "Yesterday" / date separator into #messages whenever
// the day changes compared to the last rendered message.
function insertDateSeparatorIfNeeded(dateObj) {
  const dayKey = dateObj.toDateString();
  if (window.lastRenderedDate !== dayKey) {
    window.lastRenderedDate = dayKey;
    $("#messages").append(`<div class="date-separator"><span>${formatDateLabel(dateObj)}</span></div>`);
  }
}

// --- Presence / last seen ---

function recordLastSeen(username) {
  window.lastSeenMap[username] = Date.now();
  localStorage.setItem('lastSeenMap', JSON.stringify(window.lastSeenMap));
}

function timeAgo(timestamp) {
  const diffMin = Math.floor((Date.now() - timestamp) / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

// Returns "Online" / "Last seen Xm ago" / "Offline" (if we've never seen
// this user online during this browser session or before).
function getPresenceText(username, isOnline) {
  if (isOnline) return "Online";
  const ts = window.lastSeenMap[username];
  return ts ? `Last seen ${timeAgo(ts)}` : "Offline";
}

// Keeps the small presence line under the conversation title in sync.
function updateConversationPresence() {
  const recipient = window.currentRecipient;
  if (!recipient) {
    $("#conversationPresence").text("");
    return;
  }
  if (recipient === "AI Assistant") {
    $("#conversationPresence").text("Always online");
    return;
  }
  const isOnline = window.onlineUsersList.includes(recipient);
  $("#conversationPresence").text(getPresenceText(recipient, isOnline));
}

// --- Unread badges ---

function updateUnreadBadge(username) {
  const count = window.unreadCounts[username] || 0;
  const $item = $(`.user-item[data-username="${username}"]`);
  if (!$item.length) return;
  $item.find(".unread-badge").remove();
  if (count > 0) {
    $item.append(`<span class="unread-badge">${count > 9 ? "9+" : count}</span>`);
  }
}

function incrementUnread(username) {
  window.unreadCounts[username] = (window.unreadCounts[username] || 0) + 1;
  updateUnreadBadge(username);
}

function clearUnread(username) {
  window.unreadCounts[username] = 0;
  updateUnreadBadge(username);
}

// Show the user profile modal
window.showUserProfile = function(username) {
  console.log('showUserProfile called with username:', username); // Debug log
  const targetUser = username || window.currentRecipient;
  if (!targetUser) {
    console.log('No target user selected for profile view');
    alert("Please select a user to view their profile!");
    return;
  }
  window.currentProfileUser = targetUser; // Store the user being viewed
  window.socket.emit("get user profile", { username: targetUser });
};

// Show the current user's own profile
window.showOwnProfile = function() {
  console.log('showOwnProfile called, currentUsername:', window.currentUsername); // Debug log
  if (!window.currentUsername) {
    console.log('No currentUsername found');
    alert("Unable to fetch your profile. Please try logging in again.");
    return;
  }
  showUserProfile(window.currentUsername);
};

// Receive and display user profile data
window.socket.on("user profile", function({ username, sexe, dob, name, status }) {
  console.log('Received user profile data:', { username, sexe, dob, name, status }); // Debug log
  console.log('Current profile user:', window.currentProfileUser); // Debug log
  if (username !== window.currentProfileUser) {
    console.log('Ignoring user profile data for:', username, 'as it does not match currentProfileUser');
    return;
  }
  const dobFormatted = dob ? new Date(dob).toLocaleDateString() : "Unknown";
  const isOnline = status === "Online";
  $("#profileUsername").text(username || "Unknown");
  $("#profileStatus").text(getPresenceText(username, isOnline));
  $("#dOB").text(dobFormatted);
  $("#profileSexe").text(sexe || "Unknown");
  $("#profileName").text(name || "Unknown");
  // Add the "Message" button
  const messageButton = `
    <button class="btn btn-primary btn-sm message-user-btn me-2" data-username="${username}">
      <i class="fas fa-comments"></i> Message
    </button>
  `;
  $("#profileActions").find(".message-button-container").remove(); // Remove any existing button
  $("#profileActions").prepend(`<div class="message-button-container">${messageButton}</div>`); // Add to the start
  // Add click handler for the "Message" button
  $(".message-user-btn").off("click").on("click", function() {
    const targetUser = $(this).data("username");
    console.log('Message button clicked, opening conversation with:', targetUser); // Debug log
    showConversation(targetUser);
    $("#profileModal").removeClass("active"); // Close the modal
  });
  $("#profileModal").addClass("active"); // Show the modal
});

// Hide the user profile modal
window.hideProfileModal = function() {
  console.log('hideProfileModal called'); // Debug log
  $("#profileModal").removeClass("active");
  window.currentProfileUser = null; // Clear the current profile user
};

// Close modal by clicking outside
$(document).on('click', '.modal-overlay', function(e) {
  if ($(e.target).hasClass('modal-overlay')) {
    console.log('Clicked outside modal, closing'); // Debug log
    hideProfileModal();
  }
});

// Debug click handler for the "Close" button
$(document).on('click', '.btn-secondary', function() {
  console.log('Close button clicked'); // Debug log
  hideProfileModal();
});

// Open the search modal
window.openUserSearch = function() {
  console.log('Opening user search modal'); // Debug log
  $("#userSearchModal").modal("show");
  $("#userSearchInput").val(""); // Clear input
  $(".user-search-results").empty(); // Clear previous results
  fetchAllUsers(""); // Initial fetch with empty query
};

// Fetch all users from the database
function fetchAllUsers(query) {
  console.log('Fetching users with query:', query); // Debug log
  socket.emit("search users", { query }); // Send search query to server
}

// Handle search input
$("#userSearchInput").on("input", function() {
  const query = $(this).val().trim().toLowerCase();
  fetchAllUsers(query);
});

// Receive and display search results
socket.on("user search results", function(users) {
  console.log('Received user search results:', users); // Debug log
  const $results = $(".user-search-results");
  $results.empty();
  if (users.length === 0) {
    $results.append('<div class="list-group-item">No users found</div>');
  } else {
    users.forEach(user => {
      const statusText = getPresenceText(user.username, user.online);
      $results.append(
        `<div class="list-group-item" data-username="${user.username}">
          ${user.username} <small>(${statusText})</small>
        </div>`
      );
    });
    // Add click handler for profile
    $results.find(".list-group-item").click(function() {
      const username = $(this).data("username");
      showUserProfile(username); // Reuse existing function
      $("#userSearchModal").modal("hide"); // Close modal after selection
    });
  }
});

// Open the conversation list modal
window.openConversationList = function() {
  console.log('Opening conversation list modal'); // Debug log
  $("#conversationListModal").modal("show");
  $(".conversation-list").empty(); // Clear previous results
  socket.emit("get conversation list"); // Fetch the list of conversations
};

// Receive and display the conversation list
socket.on("conversation list", function(users) {
  console.log('Received conversation list:', users); // Debug log
  const $conversationList = $(".conversation-list");
  $conversationList.empty();
  if (users.length === 0) {
    $conversationList.append('<div class="list-group-item">No conversations found</div>');
  } else {
    users.forEach(user => {
      const statusText = getPresenceText(user.username, user.online);
      $conversationList.append(
        `<div class="list-group-item conversation-item" data-username="${user.username}">
          ${user.username} <small>(${statusText})</small>
        </div>`
      );
    });
    // Add click handler to open conversation
    $conversationList.find(".conversation-item").click(function() {
      const username = $(this).data("username");
      showConversation(username);
      $("#conversationListModal").modal("hide"); // Close modal after selection
    });
  }
});

// Event handlers
$(function() {
  console.log('Setting up initial event handlers'); // Debug log
  if (window.darkMode) {
    document.body.dataset.theme = "dark";
    $("#themeToggle i").removeClass("fa-moon").addClass("fa-sun");
  }
  $("#themeToggle").click(toggleDarkMode);
  $(".conversation-header .btn-light").click(showUserList);

  // Textarea auto-grow: expands as the user types, up to a max height
  // (see max-height in enhancements.css) then scrolls internally.
  $("#message").on("input", function() {
    this.style.height = "auto";
    this.style.height = Math.min(this.scrollHeight, 120) + "px";
  });

  // "Scroll to bottom" floating button
  $("#scrollToBottomBtn").on("click", function() {
    scrollMessages(true);
  });

  // Logout
  $("#logoutBtn").on("click", function() {
    if (confirm("Are you sure you want to logout?")) {
      window.location.href = "/logout";
    }
  });
});