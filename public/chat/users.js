// users.js
$(function() {
  window.previousOnlineUsers = window.previousOnlineUsers || new Set();

  $("#userSearch").on("input", function() {
    const searchTerm = $(this).val().toLowerCase();
    $(".user-item").each(function() {
      const userName = $(this).text().toLowerCase();
      $(this).toggle(userName.includes(searchTerm));
    });
  });

  window.socket.on("updateUserList", function(users) {
    // Anyone who was online before but isn't in this update just went
    // offline — remember when, so we can show "Last seen X ago" later.
    window.previousOnlineUsers.forEach(function(prevUser) {
      if (!users.includes(prevUser)) {
        recordLastSeen(prevUser);
      }
    });
    window.previousOnlineUsers = new Set(users);
    window.onlineUsersList = users;

    $(".user-list-body").empty();
    $("#onlineCount").text(users.length + 1); // +1 for AI Assistant

    // Add AI Assistant as the first item
    $(".user-list-body").append(
      `<button class="list-group-item list-group-item-action user-item ai-assistant" data-username="AI Assistant">
        <span class="online-status online"></span>
        AI Assistant <small>(Online)</small>
      </button>`
    ).find(".user-item:first").click(function() {
      $(this).removeClass("unread");
      clearUnread("AI Assistant");
      showConversation("AI Assistant");
    });

    // Add other online users
    users.forEach(user => {
      $(".user-list-body").append(
        `<button class="list-group-item list-group-item-action user-item" data-username="${user}">
          <span class="online-status online"></span>
          ${user} <small>(Online)</small>
        </button>`
      ).find(".user-item:last").click(function() {
        $(this).removeClass("unread");
        clearUnread(user);
        showConversation(user);
      });
    });

    // The list above was rebuilt from scratch, so re-apply any unread
    // badges that were already tracked before this update.
    Object.keys(window.unreadCounts).forEach(function(username) {
      updateUnreadBadge(username);
    });

    // If a conversation is open, keep its presence line accurate.
    updateConversationPresence();
  });
});