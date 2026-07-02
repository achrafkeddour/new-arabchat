// webrtc.js
// Ensure socket is globally accessible
window.socket = window.socket || io();

// WebRTC Configuration
const peerConnectionConfig = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
  ]
};

// Global Variables
window.localStream = null;
window.peerConnection = null;
window.activeCallUser = null;
window.isVideoCall = false;

// Function to initiate a voice call
function initiateVoiceCall() {
  if (!window.currentRecipient) {
    alert("Please select a user to call!");
    return;
  }
  window.isVideoCall = false;
  window.activeCallUser = window.currentRecipient;
  console.log(`Initiating voice call with ${window.activeCallUser}`);
  startLocalStream(false)
    .then(() => {
      createPeerConnection();
      window.peerConnection.addStream(window.localStream);
      window.peerConnection.createOffer()
        .then(offer => window.peerConnection.setLocalDescription(offer))
        .then(() => {
          window.socket.emit("call user", { 
            recipient: window.activeCallUser, 
            offer: window.peerConnection.localDescription, 
            video: false 
          });
          showInCallUI(window.activeCallUser, false);
          $("#ringtone")[0].play();
        })
        .catch(err => console.error("Error creating offer:", err));
    })
    .catch(err => console.error("Failed to get local stream:", err));
}

// Function to initiate a video call
function initiateVideoCall() {
  if (!window.currentRecipient) {
    alert("Please select a user to call!");
    return;
  }
  window.isVideoCall = true;
  window.activeCallUser = window.currentRecipient;
  console.log(`Initiating video call with ${window.activeCallUser}`);
  startLocalStream(true)
    .then(() => {
      createPeerConnection();
      window.peerConnection.addStream(window.localStream);
      $("#localVideo")[0].srcObject = window.localStream; // Display local video
      window.peerConnection.createOffer()
        .then(offer => window.peerConnection.setLocalDescription(offer))
        .then(() => {
          window.socket.emit("call user", { 
            recipient: window.activeCallUser, 
            offer: window.peerConnection.localDescription, 
            video: true 
          });
          showInCallUI(window.activeCallUser, true);
          $("#ringtone")[0].play();
        })
        .catch(err => console.error("Error creating offer:", err));
    })
    .catch(err => console.error("Failed to get local stream:", err));
}

// Function to start local media stream
function startLocalStream(includeVideo) {
  console.log(`Requesting local ${includeVideo ? 'video and audio' : 'audio only'} stream...`);
  const constraints = { audio: true, video: includeVideo ? { width: 320, height: 240 } : false };
  return navigator.mediaDevices.getUserMedia(constraints)
    .then(stream => {
      window.localStream = stream;
      console.log("Local stream initialized.");
    });
}

// Function to create a new PeerConnection
function createPeerConnection() {
  console.log("Creating new PeerConnection...");
  window.peerConnection = new RTCPeerConnection(peerConnectionConfig);
  window.peerConnection.onicecandidate = event => {
    if (event.candidate) {
      window.socket.emit("webrtc signal", { 
        recipient: window.activeCallUser, 
        signal: { ice: event.candidate } 
      });
      console.log("Sent ICE candidate:", event.candidate);
    }
  };
  window.peerConnection.onaddstream = event => {
    console.log("Received remote stream via onaddstream");
    $("#remoteVideo")[0].srcObject = event.stream;
  };
  window.peerConnection.ontrack = event => {
    console.log("Received remote stream via ontrack");
    $("#remoteVideo")[0].srcObject = event.streams[0];
  };
  window.peerConnection.oniceconnectionstatechange = () => {
    console.log("ICE connection state:", window.peerConnection.iceConnectionState);
    if (window.peerConnection.iceConnectionState === "disconnected" || window.peerConnection.iceConnectionState === "failed") {
      endCall();
    }
  };
}

// Function to show the call modal for incoming calls
function showCallModal(caller, offer, video) {
  $("#callModal").addClass("active");
  $("#callStatus").text(`Incoming ${video ? 'Video' : 'Voice'} Call`);
  $("#callerInfo").text(`Call from: ${caller}`);
  window.currentRecipient = caller;
  window.incomingOffer = offer;
  window.isVideoCall = video;
  if (video) $("#videoContainer").show();
  else $("#videoContainer").hide();
  $("#ringtone")[0].play();
}

// Function to hide the call modal
function hideCallModal() {
  $("#callModal").removeClass("active");
  $("#callStatus").text("");
  $("#callerInfo").text("");
  $("#callButtons").show();
  $("#inCallControls").hide();
  $("#videoContainer").hide();
  $("#ringtone")[0].pause();
}

// Function to show in-call UI
function showInCallUI(caller, video) {
  $("#callModal").addClass("active");
  $("#callStatus").text(`In ${video ? 'Video' : 'Voice'} Call`);
  $("#callerInfo").text(`Talking with: ${caller}`);
  $("#callButtons").hide();
  $("#inCallControls").show();
  $("#activeCallUser").text(caller);
  if (video) $("#videoContainer").show();
  else $("#videoContainer").hide();
}

// Global function to answer the call
window.answerCall = function() {
  $("#callButtons").hide();
  $("#inCallControls").show();
  window.activeCallUser = window.currentRecipient;
  startLocalStream(window.isVideoCall)
    .then(() => {
      createPeerConnection();
      window.peerConnection.addStream(window.localStream);
      if (window.isVideoCall) $("#localVideo")[0].srcObject = window.localStream;
      const remoteOffer = window.incomingOffer;
      window.peerConnection.setRemoteDescription(new RTCSessionDescription(remoteOffer))
        .then(() => window.peerConnection.createAnswer())
        .then(answer => window.peerConnection.setLocalDescription(answer))
        .then(() => {
          window.socket.emit("answer call", { 
            recipient: window.activeCallUser, 
            answer: window.peerConnection.localDescription 
          });
          showInCallUI(window.activeCallUser, window.isVideoCall);
        })
        .catch(err => console.error("Error answering call:", err));
    })
    .catch(err => console.error("Stream error:", err));
};

// Global function to decline the call
window.declineCall = function() {
  window.socket.emit("end call", { recipient: window.currentRecipient });
  hideCallModal();
};

// Global function to end the call
window.endCall = function() {
  if (window.peerConnection) {
    window.peerConnection.close();
    window.peerConnection = null;
  }
  if (window.localStream) {
    window.localStream.getTracks().forEach(track => track.stop());
    window.localStream = null;
  }
  window.socket.emit("end call", { recipient: window.activeCallUser });
  hideCallModal();
  $("#localVideo")[0].srcObject = null;
  $("#remoteVideo")[0].srcObject = null;
  window.activeCallUser = null;
  window.isVideoCall = false;
};

// Socket event listeners
window.socket.on("call user", function({ caller, offer, video }) {
  showCallModal(caller, offer, video);
});

window.socket.on("answer call", function({ answer }) {
  window.peerConnection.setRemoteDescription(new RTCSessionDescription(answer))
    .catch(err => console.error("Error setting remote description:", err));
});

window.socket.on("webrtc signal", function({ signal }) {
  if (signal.ice) {
    window.peerConnection.addIceCandidate(new RTCIceCandidate(signal.ice))
      .catch(err => console.error("Error adding ICE candidate:", err));
  }
});

window.socket.on("call ended", function() {
  endCall();
});