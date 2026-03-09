function createPrivateRoom(userA, userB){
    return [userA,userB].sort().join("_");
}

module.exports = {createPrivateRoom};