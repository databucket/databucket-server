import {notifierChangeAdapter} from "../../utils/JsonHelper";

const UserReducer = (state, action) => {
    switch (action.type) {
        case "FETCH_USERS":
            return {
                ...state,
                users: action.payload
            };
        case "ADD_USER":
            return {
                ...state,
                users: [...state.users, action.payload]
            };
        case "EDIT_USER":
            const updatedUser = action.payload;
            const updatedUsers = state.users.map(user => {
                if (user.id === updatedUser.id)
                    return updatedUser;
                return user;
            });
            return {
                ...state,
                users: updatedUsers
            };
        case "REMOVE_USER":
            return {
                ...state,
                users: state.users.filter(user => user.id !== action.payload)
            };
        case "NOTIFY_USERS":
            return {
                ...state,
                users: notifierChangeAdapter(state.users, action.payload)
            };
        default:
            return state;
    }
};

export default UserReducer;